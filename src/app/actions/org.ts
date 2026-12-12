"use server";
import { b, n, obj, run, s } from "@/server/action";
import { getFileFromForm, saveUpload } from "@/server/storage";
import * as events from "@/server/services/events";
import * as apps from "@/server/services/applications";
import { retryEmail } from "@/server/mail/outbox";
import { requireAdmin, requireOrganizer } from "@/server/auth/authz";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { DEFAULT_TEMPLATES } from "@/server/mail/templates";
import { z } from "zod";
import type { EventRoleType } from "@/generated/prisma/client";
import { redirect } from "next/navigation";

const EVENT_FIELDS = ["name", "slug", "year", "description", "location", "contactEmail", "contactPhone", "rules", "applicationStart", "applicationEnd", "confirmDays", "trainingStart", "trainingEnd", "creativeDeadline", "jamStart", "jamEnd", "themeRevealAt", "resultsAt", "votingEnd", "programmerQuota", "designerQuota"];
const eventInput = (fd: FormData) => {
  const o: Record<string, string | undefined> = obj(fd, EVENT_FIELDS);
  if (!o.votingEnd) delete o.votingEnd;
  return o;
};

export async function createEventAction(_: unknown, fd: FormData) {
  let id = "";
  const r = await run(async (a) => { id = (await events.createEvent(a, eventInput(fd), s(fd, "copyFrom") || undefined)).id; }, { revalidate: "/admin" });
  if (r.ok && id) redirect(`/panel/${id}/ayarlar`);
  return r;
}
export async function updateEventAction(_: unknown, fd: FormData) {
  return run((a) => events.updateEvent(a, s(fd, "eventId"), eventInput(fd)), { msg: "Etkinlik bilgileri kaydedildi.", revalidate: "/" });
}
export async function setStatusAction(_: unknown, fd: FormData) {
  return run((a) => events.setStatus(a, s(fd, "eventId"), s(fd, "status") as "PUBLISHED"), { msg: "Durum güncellendi.", revalidate: "/" });
}
export async function configAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    let raw: unknown;
    try { raw = JSON.parse(s(fd, "config")); } catch { throw new z.ZodError([{ code: "custom", path: ["config"], message: "Geçersiz JSON", input: "" }]); }
    await events.updateConfig(a, s(fd, "eventId"), raw);
  }, { msg: "Yapılandırma kaydedildi.", revalidate: "/panel" });
}
export async function faqAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const qs = fd.getAll("q").map(String), as = fd.getAll("a").map(String);
    await events.updateFaq(a, s(fd, "eventId"), qs.map((q, i) => ({ q, a: as[i] ?? "" })).filter((x) => x.q.trim() && x.a.trim()));
  }, { msg: "SSS kaydedildi.", revalidate: "/" });
}
export async function themeAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const eventId = s(fd, "eventId");
    await requireOrganizer(a, eventId);
    const up = async (k: string) => { const f = getFileFromForm(fd, k); return f ? (await saveUpload(f, { purpose: "THEME_IMAGE", ownerId: a.id, eventId })).id : undefined; };
    await events.createThemeVersion(a, eventId, obj(fd, ["primaryColor", "accentColor", "bgColor", "fontFamily", "layout"]), { logoFileId: await up("logo"), coverFileId: await up("cover"), bgFileId: await up("bg") }, b(fd, "activate"));
  }, { msg: "Yeni tema sürümü oluşturuldu.", revalidate: "/" });
}
export async function activateThemeAction(_: unknown, fd: FormData) {
  return run((a) => events.activateTheme(a, s(fd, "eventId"), s(fd, "themeId")), { msg: "Tema etkinleştirildi.", revalidate: "/" });
}
export async function assignRoleAction(_: unknown, fd: FormData) {
  return run((a) => events.assignRole(a, s(fd, "eventId"), s(fd, "email"), s(fd, "name"), s(fd, "role") as EventRoleType), { msg: "Rol atandı. Kişi şifre sıfırlama ile hesabına erişebilir.", revalidate: "/panel" });
}
export async function revokeRoleAction(_: unknown, fd: FormData) {
  return run((a) => events.revokeRole(a, s(fd, "eventId"), s(fd, "userId"), s(fd, "role") as EventRoleType), { msg: "Rol kaldırıldı.", revalidate: "/panel" });
}

// Başvuru değerlendirme
export async function reviewAction(_: unknown, fd: FormData) {
  const scores: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (k.startsWith("score.") && typeof v === "string") scores[k.slice(6)] = v;
  return run((a) => apps.saveReview(a, s(fd, "applicationId"), scores, s(fd, "note")), { msg: "Puanınız kaydedildi.", revalidate: "/panel" });
}
export async function verifyStudentAction(_: unknown, fd: FormData) {
  return run((a) => apps.setStudentVerified(a, s(fd, "applicationId"), b(fd, "verified")), { msg: "Güncellendi.", revalidate: "/panel" });
}
export async function decideAction(_: unknown, fd: FormData) {
  const d = s(fd, "decision");
  return run((a) => (d === "ACCEPT" ? apps.acceptApplication(a, s(fd, "applicationId"), s(fd, "reason") || undefined) : apps.decideApplication(a, s(fd, "applicationId"), d as "REJECTED" | "WAITLISTED", s(fd, "reason"))), { msg: "Karar kaydedildi; e-posta kuyruğa alındı.", revalidate: "/panel" });
}
export async function autoSelectAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const eventId = s(fd, "eventId");
    await requireOrganizer(a, eventId);
    const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
    let accepted = 0, waitlisted = 0;
    for (const cat of ["PROGRAMMER", "DESIGNER"] as const) {
      const quota = cat === "PROGRAMMER" ? ev.programmerQuota : ev.designerQuota;
      const used = await db.application.count({ where: { eventId, category: cat, status: { in: ["INVITED", "CONFIRMED"] } } });
      const pool = (await apps.rankApplications(eventId, { category: cat, status: "SUBMITTED" })).filter((x) => x.reviews.length > 0);
      const take = Math.max(0, quota - used);
      for (const x of pool.slice(0, take)) { await apps.acceptApplication(a, x.id, "Puan sıralamasına göre asil liste"); accepted++; }
      for (const x of pool.slice(take, take + n(fd, "waitlist"))) { await apps.decideApplication(a, x.id, "WAITLISTED", "Puan sıralamasına göre yedek liste"); waitlisted++; }
    }
    return `${accepted} aday kabul edildi, ${waitlisted} aday yedek listeye alındı.`;
  }, { revalidate: "/panel" });
}
export async function githubAction(_: unknown, fd: FormData) {
  return run(async (a) => { const r = await apps.refreshGithub(a, s(fd, "applicationId")); return r.ok ? "GitHub verisi güncellendi." : String((r as { error?: string }).error); }, { revalidate: "/panel" });
}
export async function retryEmailAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const m = await db.emailOutbox.findUniqueOrThrow({ where: { id: s(fd, "id") } });
    // E-posta bir başvuruya bağlıysa o etkinliğin organizatörü; değilse sistem yöneticisi
    const app = m.relatedType === "Application" && m.relatedId ? await db.application.findUnique({ where: { id: m.relatedId } }) : null;
    if (app) await requireOrganizer(a, app.eventId); else requireAdmin(a);
    await retryEmail(m.id);
  }, { msg: "Yeniden gönderim kuyruğa alındı.", revalidate: "/panel" });
}
export async function emailTemplateAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    requireAdmin(a);
    const key = s(fd, "key");
    if (!DEFAULT_TEMPLATES[key]) throw new Error("unknown template");
    const d = z.object({ subject: z.string().trim().min(3).max(200), body: z.string().trim().min(5).max(5000) }).parse({ subject: s(fd, "subject"), body: s(fd, "body") });
    await db.emailTemplate.upsert({ where: { key }, create: { key, ...d }, update: d });
    await audit({ actorId: a.id, action: "email_template.update", entityType: "EmailTemplate", entityId: key });
  }, { msg: "Şablon kaydedildi.", revalidate: "/admin" });
}
export async function userActiveAction(_: unknown, fd: FormData) {
  return run((a) => events.setUserActive(a, s(fd, "userId"), b(fd, "active")), { msg: "Kullanıcı güncellendi.", revalidate: "/admin" });
}
export async function facultyAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    requireAdmin(a);
    const fac = z.string().trim().min(2).max(120).parse(s(fd, "faculty"));
    const f = await db.faculty.upsert({ where: { name: fac }, create: { name: fac }, update: { isActive: true } });
    const dept = s(fd, "department").trim();
    if (dept) await db.department.upsert({ where: { facultyId_name: { facultyId: f.id, name: z.string().min(2).max(120).parse(dept) } }, create: { facultyId: f.id, name: dept }, update: { isActive: true } });
  }, { msg: "Liste güncellendi.", revalidate: "/admin" });
}
export async function toggleDepartmentAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    requireAdmin(a);
    await db.department.update({ where: { id: s(fd, "id") }, data: { isActive: b(fd, "active") } });
  }, { msg: "Güncellendi.", revalidate: "/admin" });
}

/** Yapılandırma formu: tüm değerler yönetim panelinden ayarlanır, zod şemasıyla doğrulanır */
export async function configFormAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const json = (k: string) => { try { return JSON.parse(s(fd, k) || "[]"); } catch { throw new z.ZodError([{ code: "custom", path: [k], message: `${k}: geçersiz JSON`, input: "" }]); } };
    const bonus: Record<string, number> = {};
    for (const y of ["1", "2", "3", "4", "5", "6"]) { const v = n(fd, `bonus${y}`); if (v > 0) bonus[y] = v; }
    const cfg = {
      allowedEmailDomains: s(fd, "domains").split(/[,\s]+/).map((d) => d.trim().toLowerCase()).filter(Boolean),
      transcriptMaxMb: n(fd, "transcriptMaxMb"),
      requiredOptional: { github: b(fd, "req.github"), portfolio: b(fd, "req.portfolio"), experience: b(fd, "req.experience"), tools: b(fd, "req.tools"), motivation: b(fd, "req.motivation") },
      customFields: json("customFields"),
      selection: { classYearBonus: bonus, priorRejectedBonus: n(fd, "priorRejectedBonus") },
      attendance: { thresholdPct: n(fd, "thresholdPct"), lateCountsAsPresent: b(fd, "lateCounts"), excusedCountsAsPresent: b(fd, "excusedCounts"), qrTtlSeconds: n(fd, "qrTtl"), warnBelowPct: n(fd, "warnBelowPct") },
      creativeInputs: json("creativeInputs"),
      teams: { teamCount: n(fd, "teamCount"), programmersPerTeam: n(fd, "ppt"), designersPerTeam: n(fd, "dpt") },
      certificates: { participantMinAttendancePct: n(fd, "certMinPct"), requireSubmission: b(fd, "certReqSubmission") },
      visibility: { showParticipants: b(fd, "vis.participants"), showTrainings: b(fd, "vis.trainings"), showCountdown: b(fd, "vis.countdown") },
    };
    await events.updateConfig(a, s(fd, "eventId"), cfg);
  }, { msg: "Yapılandırma kaydedildi.", revalidate: "/" });
}
