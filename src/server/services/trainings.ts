import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { AppError, forbidden, isUniqueViolation, notFound, rule } from "../errors";
import { hmac, safeEqual } from "../crypto";
import { hasEventRole, requireEventRole, requireOrganizer, type Principal } from "../auth/authz";
import { parseEventConfig } from "@/lib/event-config";
import { fieldErrors, optionalUrl } from "@/lib/validation";
import type { AttendanceStatus, StaffRole } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";

export const trainingSchema = z
  .object({
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().max(5000).default(""),
    location: z.string().trim().min(2).max(200),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
  })
  .refine((t) => t.endsAt > t.startsAt, { path: ["endsAt"], message: "Bitiş başlangıçtan sonra olmalı" });

async function notifyParticipants(eventId: string, title: string, body: string, link: string) {
  const users = await db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", revokedAt: null }, select: { userId: true } });
  if (users.length) await db.notification.createMany({ data: users.map((u) => ({ userId: u.userId, title, body, link })) });
}

export async function upsertTraining(p: Principal, eventId: string, input: unknown, staff: { userId: string; role: StaffRole }[], trainingId?: string) {
  await requireOrganizer(p, eventId);
  const parsed = trainingSchema.safeParse(input);
  if (!parsed.success) throw new AppError("VALIDATION", "Formu kontrol edin.", fieldErrors(parsed.error));
  // Personel yalnızca etkinlikte eğitmen/yardımcı rolüne sahip kişilerden seçilebilir
  for (const s of staff) {
    const ok = await db.eventRole.findFirst({ where: { eventId, userId: s.userId, role: s.role, revokedAt: null } });
    if (!ok) throw rule("Seçilen eğitmen bu etkinlikte ilgili role sahip değil.");
  }
  return db.$transaction(async (tx) => {
    let t;
    if (trainingId) {
      const old = await tx.training.findUnique({ where: { id: trainingId } });
      if (!old || old.eventId !== eventId) throw notFound();
      t = await tx.training.update({ where: { id: trainingId }, data: parsed.data });
      await tx.trainingStaff.deleteMany({ where: { trainingId } });
      if (old.startsAt.getTime() !== t.startsAt.getTime() || old.location !== t.location) {
        await notifyParticipants(eventId, "Program değişikliği", `"${t.title}" eğitiminin zamanı/yeri güncellendi.`, `/panel/${t.eventId}/egitimler/${t.id}`);
      }
    } else {
      t = await tx.training.create({ data: { ...parsed.data, eventId } });
    }
    if (staff.length) await tx.trainingStaff.createMany({ data: staff.map((s) => ({ trainingId: t.id, userId: s.userId, role: s.role })) });
    await audit({ actorId: p.id, action: trainingId ? "training.update" : "training.create", entityType: "Training", entityId: t.id, eventId }, tx);
    return t;
  });
}

/** Eğitime erişim: organizatör, eğitimin personeli veya etkinlik katılımcısı */
export async function canViewTraining(p: Principal, trainingId: string) {
  const t = await db.training.findUnique({ where: { id: trainingId }, include: { staff: true } });
  if (!t) return null;
  if (t.staff.some((s) => s.userId === p.id)) return t;
  if (await hasEventRole(p, t.eventId, ["ORGANIZER", "PARTICIPANT", "INSTRUCTOR", "ASSISTANT"])) return t;
  return null;
}

const isStaffOrOrganizer = async (p: Principal, trainingId: string) => {
  const t = await db.training.findUnique({ where: { id: trainingId }, include: { staff: true } });
  if (!t) throw notFound();
  if (!t.staff.some((s) => s.userId === p.id) && !(await hasEventRole(p, t.eventId, ["ORGANIZER"]))) throw forbidden();
  return t;
};

export async function addMaterial(p: Principal, trainingId: string, input: { title: string; type: string; url?: string }, fileId?: string) {
  const t = await isStaffOrOrganizer(p, trainingId);
  const d = z
    .object({ title: z.string().trim().min(2).max(150), type: z.enum(["NOTE", "SLIDES", "PDF", "CODE", "VIDEO", "LINK"]), url: optionalUrl })
    .parse(input);
  if (!fileId && !d.url) throw new AppError("VALIDATION", "Dosya veya bağlantı ekleyin.");
  await db.trainingMaterial.create({ data: { trainingId, uploaderId: p.id, title: d.title, type: d.type, url: d.url ?? null, fileId: fileId ?? null } });
  await notifyParticipants(t.eventId, "Yeni eğitim materyali", `"${t.title}" için yeni materyal paylaşıldı.`, `/panel/${t.eventId}/egitimler/${t.id}`);
}

export async function askQuestion(p: Principal, trainingId: string, body: string) {
  const t = await canViewTraining(p, trainingId);
  if (!t) throw forbidden();
  await db.trainingQuestion.create({ data: { trainingId, userId: p.id, body: z.string().trim().min(3).max(2000).parse(body) } });
}

export async function answerQuestion(p: Principal, questionId: string, answer: string) {
  const q = await db.trainingQuestion.findUnique({ where: { id: questionId } });
  if (!q) throw notFound();
  await isStaffOrOrganizer(p, q.trainingId);
  await db.trainingQuestion.update({ where: { id: questionId }, data: { answer: z.string().trim().min(1).max(4000).parse(answer), answeredById: p.id, answeredAt: new Date() } });
  const tr = await db.training.findUniqueOrThrow({ where: { id: q.trainingId }, select: { eventId: true } });
  await db.notification.create({ data: { userId: q.userId, title: "Sorunuz yanıtlandı", body: "Eğitim sorunuza yanıt verildi.", link: `/panel/${tr.eventId}/egitimler/${q.trainingId}` } });
}

export async function giveFeedback(p: Principal, trainingId: string, rating: number, comment?: string) {
  const t = await db.training.findUnique({ where: { id: trainingId } });
  if (!t) throw notFound();
  await requireEventRole(p, t.eventId, ["PARTICIPANT"]);
  if (t.startsAt > new Date()) throw rule("Eğitim başlamadan değerlendirme yapılamaz.");
  const r = z.number().int().min(1).max(5).parse(rating);
  await db.trainingFeedback.upsert({
    where: { trainingId_userId: { trainingId, userId: p.id } },
    create: { trainingId, userId: p.id, rating: r, comment: comment?.slice(0, 1000) || null },
    update: { rating: r, comment: comment?.slice(0, 1000) || null },
  });
}

// ───────────── Yoklama ─────────────

/** Süreli QR jetonu: HMAC(eğitim, bitiş zamanı, sürüm). Sunucu durumu gerektirmez, süresi dolunca reddedilir. */
export async function issueQrToken(p: Principal, trainingId: string, now = Date.now()) {
  const t = await db.training.findUnique({ where: { id: trainingId }, include: { event: true } });
  if (!t) throw notFound();
  await requireEventRole(p, t.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
  const ttl = parseEventConfig(t.event.config).attendance.qrTtlSeconds;
  const exp = now + ttl * 1000;
  const sig = hmac(`qr:${t.id}:${exp}:${t.qrSecretVersion}`);
  return { token: `${t.id}.${exp}.${sig}`, exp, ttl };
}

export async function checkInWithQr(p: Principal, token: string, now = Date.now()) {
  const m = /^([a-z0-9]{10,40})\.(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!m) throw rule("Geçersiz QR kodu.");
  const [, trainingId, expStr, sig] = m;
  const t = await db.training.findUnique({ where: { id: trainingId! }, include: { event: true } });
  if (!t || !safeEqual(sig!, hmac(`qr:${t.id}:${expStr}:${t.qrSecretVersion}`))) throw rule("Geçersiz QR kodu.");
  if (Number(expStr) < now) throw rule("QR kodunun süresi dolmuş. Ekrandaki güncel kodu okutun.");
  await requireEventRole(p, t.eventId, ["PARTICIPANT"]);
  const lateAfter = t.startsAt.getTime() + 15 * 60_000;
  const status: AttendanceStatus = now > lateAfter ? "LATE" : "PRESENT";
  try {
    const a = await db.attendance.create({ data: { trainingId: t.id, userId: p.id, status, method: "QR" } });
    await db.attendanceHistory.create({ data: { attendanceId: a.id, newStatus: status, actorId: p.id, reason: "QR" } });
    return { status, training: t.title };
  } catch (e) {
    if (isUniqueViolation(e)) throw rule("Bu eğitim için yoklamanız zaten alınmış.");
    throw e;
  }
}

export async function setAttendance(p: Principal, trainingId: string, userId: string, status: AttendanceStatus, reason?: string) {
  const t = await db.training.findUnique({ where: { id: trainingId } });
  if (!t) throw notFound();
  await requireEventRole(p, t.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
  if (!(await hasEventRole({ id: userId, isSystemAdmin: false }, t.eventId, ["PARTICIPANT"]))) throw rule("Kişi bu etkinliğin katılımcısı değil.");
  await db.$transaction(async (tx) => {
    const existing = await tx.attendance.findUnique({ where: { trainingId_userId: { trainingId, userId } } });
    if (existing?.status === status) return;
    const a = existing
      ? await tx.attendance.update({ where: { id: existing.id }, data: { status, method: "MANUAL" } })
      : await tx.attendance.create({ data: { trainingId, userId, status, method: "MANUAL" } });
    await tx.attendanceHistory.create({ data: { attendanceId: a.id, oldStatus: existing?.status ?? null, newStatus: status, actorId: p.id, reason: reason?.slice(0, 300) || null } });
  });
}

/** Devam oranı: yalnızca başlamış eğitimler sayılır; geç/mazeretli sayımı ayarlanabilir */
export async function attendanceSummary(eventId: string, userIds?: string[]) {
  const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const cfg = parseEventConfig(ev.config).attendance;
  const trainings = await db.training.findMany({ where: { eventId, startsAt: { lte: new Date() } }, select: { id: true } });
  const participants = await db.eventRole.findMany({
    where: { eventId, role: "PARTICIPANT", revokedAt: null, ...(userIds ? { userId: { in: userIds } } : {}) },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  const att = await db.attendance.findMany({ where: { trainingId: { in: trainings.map((t) => t.id) }, userId: { in: participants.map((x) => x.userId) } } });
  return participants.map(({ user }) => {
    const mine = att.filter((a) => a.userId === user.id);
    const counted = mine.filter(
      (a) => a.status === "PRESENT" || (a.status === "LATE" && cfg.lateCountsAsPresent) || (a.status === "EXCUSED" && cfg.excusedCountsAsPresent),
    ).length;
    const pct = trainings.length ? Math.round((counted / trainings.length) * 100) : 100;
    return {
      user,
      total: trainings.length,
      present: mine.filter((a) => a.status === "PRESENT").length,
      late: mine.filter((a) => a.status === "LATE").length,
      excused: mine.filter((a) => a.status === "EXCUSED").length,
      absent: trainings.length - mine.filter((a) => a.status !== "ABSENT").length,
      pct,
      meets: pct >= cfg.thresholdPct,
      warn: pct < cfg.warnBelowPct,
    };
  });
}

// ───────────── Ücret ve hakediş ─────────────

const money = (n: number) => Math.round(n * 100) / 100;

/** En özel tarife kazanır: kişi+eğitim > eğitim > kişi > rol varsayılanı */
export async function resolveRate(eventId: string, trainingId: string, userId: string, role: StaffRole, tx: Prisma.TransactionClient | typeof db = db) {
  const rates = await tx.feeRate.findMany({ where: { eventId, role, supersededAt: null } });
  const score = (r: (typeof rates)[number]) =>
    r.userId === userId && r.trainingId === trainingId ? 4 : !r.userId && r.trainingId === trainingId ? 3 : r.userId === userId && !r.trainingId ? 2 : !r.userId && !r.trainingId ? 1 : 0;
  const best = rates.filter((r) => score(r) > 0).sort((a, b) => score(b) - score(a) || b.createdAt.getTime() - a.createdAt.getTime())[0];
  return best ? Number(best.hourlyRate) : null;
}

export async function setFeeRate(p: Principal, eventId: string, input: { role: StaffRole; hourlyRate: number; userId?: string | null; trainingId?: string | null }) {
  await requireOrganizer(p, eventId);
  const d = z
    .object({ role: z.enum(["INSTRUCTOR", "ASSISTANT"]), hourlyRate: z.number().min(0).max(1_000_000), userId: z.string().nullish(), trainingId: z.string().nullish() })
    .parse(input);
  await db.$transaction(async (tx) => {
    // Tarife değişikliği: eskisi "superseded" olur; onaylı hakedişler snapshot olduğu için etkilenmez
    await tx.feeRate.updateMany({
      where: { eventId, role: d.role, userId: d.userId ?? null, trainingId: d.trainingId ?? null, supersededAt: null },
      data: { supersededAt: new Date() },
    });
    await tx.feeRate.create({ data: { eventId, role: d.role, hourlyRate: d.hourlyRate, userId: d.userId ?? null, trainingId: d.trainingId ?? null } });
    await audit({ actorId: p.id, action: "fee.rate_set", entityType: "FeeRate", eventId, meta: { role: d.role, rate: d.hourlyRate, userId: d.userId ?? null, trainingId: d.trainingId ?? null } }, tx);
  });
}

/** Organizatör gerçekleşen süreyi onaylar → her personel için hakediş, onay anındaki tarifeyle hesaplanır. */
export async function approveActualDuration(p: Principal, trainingId: string, minutes: number) {
  const t = await db.training.findUnique({ where: { id: trainingId }, include: { staff: true, payouts: true } });
  if (!t) throw notFound();
  await requireOrganizer(p, t.eventId);
  const m = z.number().int().min(1).max(24 * 60).parse(minutes);
  if (t.actualApprovedAt) throw rule("Süre zaten onaylanmış. Değişiklik için hakediş düzeltmesi kullanın.");
  await db.$transaction(async (tx) => {
    await tx.training.update({ where: { id: t.id }, data: { actualMinutes: m, actualApprovedAt: new Date(), actualApprovedBy: p.id } });
    for (const s of t.staff) {
      const rate = await resolveRate(t.eventId, t.id, s.userId, s.role, tx);
      if (rate === null) throw rule("Bazı eğitmenler için ücret tarifesi tanımlı değil.");
      await tx.payout.create({
        data: { eventId: t.eventId, trainingId: t.id, userId: s.userId, role: s.role, approvedMinutes: m, hourlyRate: rate, amount: money((rate * m) / 60) },
      });
    }
    await audit({ actorId: p.id, action: "training.duration_approved", entityType: "Training", entityId: t.id, eventId: t.eventId, meta: { minutes: m, planned: Math.round((t.endsAt.getTime() - t.startsAt.getTime()) / 60000) } }, tx);
  });
}

/** Hakediş düzeltmesi: snapshot tarife korunur, değişiklik ayrı tabloda ve denetim kaydında tutulur */
export async function adjustPayout(p: Principal, payoutId: string, newMinutes: number, reason: string) {
  const po = await db.payout.findUnique({ where: { id: payoutId } });
  if (!po) throw notFound();
  await requireOrganizer(p, po.eventId);
  if (po.status === "PAID") throw rule("Ödenmiş hakediş düzeltilemez.");
  const m = z.number().int().min(0).max(24 * 60).parse(newMinutes);
  const r = z.string().trim().min(5, "Düzeltme gerekçesi gerekli").max(500).parse(reason);
  const newAmount = money((Number(po.hourlyRate) * m) / 60);
  await db.$transaction(async (tx) => {
    await tx.payoutAdjustment.create({ data: { payoutId, oldMinutes: po.approvedMinutes, newMinutes: m, oldAmount: po.amount, newAmount, reason: r, actorId: p.id } });
    await tx.payout.update({ where: { id: payoutId }, data: { approvedMinutes: m, amount: newAmount } });
    await audit({ actorId: p.id, action: "payout.adjust", entityType: "Payout", entityId: payoutId, eventId: po.eventId, meta: { from: po.approvedMinutes, to: m, reason: r } }, tx);
  });
}

export async function setPayoutStatus(p: Principal, payoutId: string, status: "APPROVED" | "PAID", note?: string, paidAt?: Date) {
  const po = await db.payout.findUnique({ where: { id: payoutId } });
  if (!po) throw notFound();
  await requireOrganizer(p, po.eventId);
  const allowed = { PENDING_PAYMENT: ["APPROVED"], APPROVED: ["PAID"], PAID: [] } as const;
  if (!(allowed[po.status] as readonly string[]).includes(status)) throw rule("Geçersiz durum geçişi.");
  await db.payout.update({ where: { id: payoutId }, data: { status, ...(status === "PAID" ? { paidAt: paidAt ?? new Date(), paymentNote: note?.slice(0, 300) || null } : {}) } });
  await audit({ actorId: p.id, action: `payout.${status.toLowerCase()}`, entityType: "Payout", entityId: payoutId, eventId: po.eventId });
}

/** Eğitmen yalnızca kendi hakedişini görür; organizatör etkinliğin tamamını */
export async function listPayouts(p: Principal, eventId: string, forUserId?: string) {
  const isOrg = await hasEventRole(p, eventId, ["ORGANIZER"]);
  const userId = isOrg ? forUserId : p.id;
  if (!isOrg && forUserId && forUserId !== p.id) throw forbidden();
  if (!isOrg && !(await hasEventRole(p, eventId, ["INSTRUCTOR", "ASSISTANT"]))) throw forbidden();
  return db.payout.findMany({
    where: { eventId, ...(userId ? { userId } : {}) },
    include: { training: { select: { title: true, startsAt: true, endsAt: true } }, user: { select: { name: true, email: true } }, adjustments: true },
    orderBy: { createdAt: "asc" },
  });
}
