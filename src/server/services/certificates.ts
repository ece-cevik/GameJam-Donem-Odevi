import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { db } from "../db";
import { audit } from "../audit";
import { randomToken } from "../crypto";
import { notFound, rule } from "../errors";
import { requireOrganizer, type Principal } from "../auth/authz";
import { parseEventConfig } from "@/lib/event-config";
import { attendanceSummary } from "./trainings";
import type { CertificateType } from "@/generated/prisma/client";

const DEFAULT_TPL: Record<CertificateType, { title: string; body: string }> = {
  PARTICIPANT: { title: "Katılım Belgesi", body: "{{name}}, {{year}} yılında düzenlenen {{event}} etkinliğine katılarak eğitim kampını ve Game Jam sürecini başarıyla tamamlamıştır." },
  INSTRUCTOR: { title: "Eğitmen Teşekkür Belgesi", body: "{{name}}, {{event}} ({{year}}) kapsamında eğitmen olarak değerli katkılar sunmuştur." },
  ASSISTANT: { title: "Yardımcı Eğitmen Teşekkür Belgesi", body: "{{name}}, {{event}} ({{year}}) kapsamında yardımcı eğitmen olarak görev almıştır." },
  JURY: { title: "Jüri Teşekkür Belgesi", body: "{{name}}, {{event}} ({{year}}) Game Jam yarışmasında jüri üyesi olarak görev almıştır." },
  AWARD: { title: "Başarı Belgesi", body: "{{name}}, {{event}} ({{year}}) Game Jam yarışmasında {{award}} kazanmıştır." },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? "");
const serial = (year: number) => `GJ-${year}-${randomToken(6).replace(/[^A-Za-z0-9]/g, "X").toUpperCase()}`;

async function template(eventId: string, type: CertificateType) {
  const t = await db.certificateTemplate.findUnique({ where: { eventId_type: { eventId, type } } });
  return t ?? DEFAULT_TPL[type];
}

export async function saveTemplate(p: Principal, eventId: string, type: CertificateType, title: string, body: string) {
  await requireOrganizer(p, eventId);
  const d = z.object({ title: z.string().trim().min(3).max(120), body: z.string().trim().min(10).max(2000) }).parse({ title, body });
  await db.certificateTemplate.upsert({ where: { eventId_type: { eventId, type } }, create: { eventId, type, ...d }, update: d });
}

/** Koşullara göre otomatik belge tanımlama: devam eşiği + (ayarlanırsa) oyun teslimi; personel ve jüri; ödüller */
export async function issueCertificates(p: Principal, eventId: string) {
  await requireOrganizer(p, eventId);
  const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const cfg = parseEventConfig(ev.config).certificates;
  const vars = (name: string, extra: Record<string, string> = {}) => ({ name, event: ev.name, year: String(ev.year), ...extra });
  const toIssue: { userId: string; type: CertificateType; title: string; body: string }[] = [];

  const summary = await attendanceSummary(eventId);
  for (const s of summary) {
    if (s.pct < cfg.participantMinAttendancePct) continue;
    if (cfg.requireSubmission) {
      const tm = await db.teamMember.findUnique({ where: { eventId_userId: { eventId, userId: s.user.id } }, include: { team: { include: { game: true } } } });
      if (!tm?.team.game?.finalVersionId) continue;
    }
    const t = await template(eventId, "PARTICIPANT");
    toIssue.push({ userId: s.user.id, type: "PARTICIPANT", title: t.title, body: fill(t.body, vars(s.user.name)) });
  }
  const staff = await db.eventRole.findMany({ where: { eventId, role: { in: ["INSTRUCTOR", "ASSISTANT", "JURY"] }, revokedAt: null }, include: { user: true } });
  for (const s of staff) {
    const type = s.role as CertificateType;
    const t = await template(eventId, type);
    toIssue.push({ userId: s.userId, type, title: t.title, body: fill(t.body, vars(s.user.name)) });
  }
  const awards = await db.award.findMany({ where: { category: { eventId } }, include: { category: true, game: { include: { team: { include: { members: { include: { user: true } } } } } } } });
  for (const a of awards) {
    const label = a.category.kind === "JURY_RANK" ? `${a.rank}.lik ödülünü` : `"${a.category.name}" ödülünü`;
    const t = await template(eventId, "AWARD");
    for (const m of a.game.team.members) toIssue.push({ userId: m.userId, type: "AWARD", title: `${t.title} – ${a.category.name}${a.category.kind === "JURY_RANK" ? ` (${a.rank}.)` : ""}`, body: fill(t.body, vars(m.user.name, { award: label })) });
  }
  let created = 0;
  for (const c of toIssue) {
    const exists = await db.certificate.findUnique({ where: { eventId_userId_type_title: { eventId, userId: c.userId, type: c.type, title: c.title } } });
    if (exists) continue;
    await db.certificate.create({ data: { ...c, eventId, serial: serial(ev.year) } });
    created++;
  }
  await audit({ actorId: p.id, action: "certificates.issue", entityType: "Event", entityId: eventId, eventId, meta: { created } });
  return created;
}

export async function revokeCertificate(p: Principal, certId: string, reason: string) {
  const c = await db.certificate.findUnique({ where: { id: certId } });
  if (!c) throw notFound();
  await requireOrganizer(p, c.eventId);
  if (c.revokedAt) throw rule("Belge zaten iptal edilmiş.");
  const r = z.string().trim().min(3).max(300).parse(reason);
  await db.certificate.update({ where: { id: certId }, data: { revokedAt: new Date(), revokeReason: r } });
  await audit({ actorId: p.id, action: "certificate.revoke", entityType: "Certificate", entityId: certId, eventId: c.eventId, meta: { reason: r } });
}

/** Herkese açık doğrulama: yalnızca ad, belge türü, etkinlik ve geçerlilik döner (kişisel veri yok) */
export async function verifyCertificate(serialRaw: string) {
  const s = String(serialRaw ?? "").trim().toUpperCase();
  if (!/^GJ-\d{4}-[A-Z0-9]{6,12}$/.test(s)) return null;
  const c = await db.certificate.findUnique({ where: { serial: s }, include: { user: { select: { name: true } }, event: { select: { name: true, year: true, slug: true } } } });
  if (!c) return null;
  return { serial: c.serial, name: c.user.name, title: c.title, event: c.event, issuedAt: c.issuedAt, valid: !c.revokedAt, revokedAt: c.revokedAt };
}

export async function renderCertificatePdf(certId: string) {
  const c = await db.certificate.findUniqueOrThrow({ where: { id: certId }, include: { user: true, event: { include: { activeTheme: true } } } });
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "node_modules", "dejavu-fonts-ttf", "ttf");
  const font = await pdf.embedFont(await readFile(path.join(dir, "DejaVuSans.ttf")), { subset: true });
  const bold = await pdf.embedFont(await readFile(path.join(dir, "DejaVuSans-Bold.ttf")), { subset: true });
  const page = pdf.addPage([842, 595]);
  const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const primary = hex(c.event.activeTheme?.primaryColor ?? "#6d4aff");
  page.drawRectangle({ x: 20, y: 20, width: 802, height: 555, borderColor: primary, borderWidth: 3 });
  page.drawRectangle({ x: 20, y: 535, width: 802, height: 40, color: primary });
  page.drawText(`${c.event.name} · ${c.event.year}`, { x: 40, y: 549, size: 14, font: bold, color: rgb(1, 1, 1) });
  const center = (text: string, y: number, size: number, f = font) => page.drawText(text, { x: (842 - f.widthOfTextAtSize(text, size)) / 2, y, size, font: f, color: rgb(0.1, 0.1, 0.15) });
  center(c.title, 450, 30, bold);
  center(c.user.name, 380, 26, bold);
  // Basit satır kaydırma
  const words = c.body.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(test, 14) > 640) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => center(l, 320 - i * 22, 14));
  const verifyUrl = `${process.env.APP_URL}/belge-dogrula?no=${c.serial}`;
  const qr = await pdf.embedPng(await QRCode.toBuffer(verifyUrl, { margin: 1, width: 220 }));
  page.drawImage(qr, { x: 680, y: 50, width: 110, height: 110 });
  page.drawText(`Belge No: ${c.serial}`, { x: 40, y: 70, size: 11, font });
  page.drawText(`Doğrulama: ${verifyUrl}`, { x: 40, y: 52, size: 9, font });
  page.drawText(`Düzenlenme: ${new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" }).format(c.issuedAt)}`, { x: 40, y: 88, size: 11, font });
  if (c.revokedAt) {
    page.drawText("İPTAL EDİLDİ", { x: 250, y: 220, size: 60, font: bold, color: rgb(0.85, 0.1, 0.1), opacity: 0.5 });
  }
  pdf.setTitle(c.title);
  return Buffer.from(await pdf.save());
}
