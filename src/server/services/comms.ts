import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { forbidden, notFound } from "../errors";
import { queueEmail } from "../mail/outbox";
import { eventRoles, hasEventRole, requireOrganizer, type Principal } from "../auth/authz";
import type { EventRoleType } from "@/generated/prisma/client";

const ROLES = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"] as const;

export async function createAnnouncement(
  p: Principal,
  eventId: string,
  input: { title: string; body: string; audience: string[]; publishAt?: string; sendEmail?: boolean },
) {
  await requireOrganizer(p, eventId);
  const d = z
    .object({
      title: z.string().trim().min(3).max(150),
      body: z.string().trim().min(3).max(10000),
      audience: z.array(z.enum(ROLES)).max(5),
      publishAt: z.coerce.date().optional(),
      sendEmail: z.boolean().optional(),
    })
    .parse(input);
  const a = await db.announcement.create({
    data: { eventId, title: d.title, body: d.body, audience: d.audience, publishAt: d.publishAt ?? new Date(), sendEmail: !!d.sendEmail, createdById: p.id },
  });
  await audit({ actorId: p.id, action: "announcement.create", entityType: "Announcement", entityId: a.id, eventId });
  if (a.publishAt <= new Date()) await dispatchAnnouncement(a.id);
  return a;
}

/** Yayın zamanı gelen duyuruları hedef kitleye bildirim/e-posta olarak dağıtır (worker da çağırır). */
export async function dispatchAnnouncement(id: string) {
  const claimed = await db.announcement.updateMany({ where: { id, dispatched: false, publishAt: { lte: new Date() } }, data: { dispatched: true } });
  if (claimed.count !== 1) return;
  const a = await db.announcement.findUniqueOrThrow({ where: { id }, include: { event: true } });
  const roles = a.audience.length ? a.audience : [...ROLES];
  const targets = await db.eventRole.findMany({
    where: { eventId: a.eventId, role: { in: roles as EventRoleType[] }, revokedAt: null, user: { isActive: true } },
    include: { user: { select: { id: true, email: true } } },
    distinct: ["userId"],
  });
  const link = `${process.env.APP_URL}/panel/${a.eventId}/duyurular`;
  await db.notification.createMany({ data: targets.map((t) => ({ userId: t.userId, title: a.title, body: a.body.slice(0, 200), link: `/panel/${a.eventId}/duyurular` })) });
  if (a.sendEmail) for (const t of targets) await queueEmail(t.user.email, "announcement", { event: a.event.name, title: a.title, body: a.body, link });
}

export async function dispatchDueAnnouncements() {
  const due = await db.announcement.findMany({ where: { dispatched: false, publishAt: { lte: new Date() } }, select: { id: true } });
  for (const d of due) await dispatchAnnouncement(d.id);
  return due.length;
}

/** Kullanıcının görebileceği duyurular: herkese açık + rollerine yönelik olanlar, yayın zamanı gelmiş */
export async function visibleAnnouncements(p: Principal | null, eventId: string) {
  const roles = p ? await eventRoles(p.id, eventId) : new Set<EventRoleType>();
  const isOrg = p ? await hasEventRole(p, eventId, ["ORGANIZER"]) : false;
  const all = await db.announcement.findMany({
    where: { eventId, ...(isOrg ? {} : { publishAt: { lte: new Date() } }) },
    orderBy: { publishAt: "desc" },
    include: p ? { reads: { where: { userId: p.id } } } : undefined,
  });
  return all.filter((a) => isOrg || a.audience.length === 0 || a.audience.some((r) => roles.has(r)));
}

export async function markAnnouncementRead(p: Principal, announcementId: string) {
  const a = await db.announcement.findUnique({ where: { id: announcementId } });
  if (!a) throw notFound();
  const visible = (await visibleAnnouncements(p, a.eventId)).some((x) => x.id === a.id);
  if (!visible) throw forbidden();
  await db.announcementRead.upsert({ where: { announcementId_userId: { announcementId, userId: p.id } }, create: { announcementId, userId: p.id }, update: {} });
}

export async function markNotificationsRead(p: Principal) {
  await db.notification.updateMany({ where: { userId: p.id, readAt: null }, data: { readAt: new Date() } });
}

/**
 * Hatırlatmalar (worker tarafından saatlik çalıştırılır; aynı hatırlatma tekrar gönderilmez):
 *  - Katılım onayı bekleyenler (son 24 saat)
 *  - Yarın başlayan eğitimler
 *  - Teslim son tarihine 6 saat kala teslim yapmamış takımlar
 *  - Eksik değerlendirmesi olan jüri üyeleri (sonuçlara 24 saat kala)
 */
export async function sendReminders(now = new Date()) {
  const H = 3600_000;
  const sentKey = async (key: string) => {
    try {
      await db.rateLimit.create({ data: { key: `reminder:${key}`, windowStart: now, count: 1 } });
      return true;
    } catch {
      return false;
    }
  };
  let count = 0;
  const invites = await db.application.findMany({ where: { status: "INVITED", inviteExpiresAt: { gt: now, lt: new Date(now.getTime() + 24 * H) } }, include: { event: true } });
  for (const a of invites) {
    if (!(await sentKey(`invite:${a.id}`))) continue;
    await queueEmail(a.email, "reminder", { event: a.event.name, title: "Katılım onayı", name: a.fullName, body: "Katılımınızı onaylamak için son 24 saat.", link: `${process.env.APP_URL}/basvuru/${a.event.slug}` });
    count++;
  }
  const trainings = await db.training.findMany({ where: { startsAt: { gt: now, lt: new Date(now.getTime() + 24 * H) } }, include: { event: true } });
  for (const t of trainings) {
    if (!(await sentKey(`training:${t.id}`))) continue;
    const ps = await db.eventRole.findMany({ where: { eventId: t.eventId, role: "PARTICIPANT", revokedAt: null }, select: { userId: true } });
    await db.notification.createMany({ data: ps.map((x) => ({ userId: x.userId, title: "Yarın eğitim var", body: `${t.title} – ${t.location}`, link: `/panel/${t.eventId}/egitimler/${t.id}` })) });
    count++;
  }
  const events = await db.event.findMany({ where: { status: "PUBLISHED", jamEnd: { gt: now, lt: new Date(now.getTime() + 6 * H) } } });
  for (const ev of events) {
    const teams = await db.team.findMany({ where: { eventId: ev.id, game: null }, include: { members: { include: { user: true } } } });
    for (const t of teams) {
      if (!(await sentKey(`submit:${t.id}`))) continue;
      for (const m of t.members) await queueEmail(m.user.email, "reminder", { event: ev.name, title: "Oyun teslimi", name: m.user.name, body: "Teslim son tarihine 6 saatten az kaldı ve henüz teslim yapmadınız.", link: `${process.env.APP_URL}/panel/${ev.id}/takim` });
      count++;
    }
  }
  const judging = await db.event.findMany({ where: { status: "PUBLISHED", resultsAt: { gt: now, lt: new Date(now.getTime() + 24 * H) } } });
  for (const ev of judging) {
    const games = await db.game.count({ where: { eventId: ev.id, finalVersionId: { not: null } } });
    const jury = await db.eventRole.findMany({ where: { eventId: ev.id, role: "JURY", revokedAt: null }, include: { user: true } });
    for (const j of jury) {
      const done = await db.juryEvaluation.count({ where: { juryId: j.userId, status: "SUBMITTED", game: { eventId: ev.id } } });
      if (done >= games || !(await sentKey(`jury:${ev.id}:${j.userId}`))) continue;
      await queueEmail(j.user.email, "reminder", { event: ev.name, title: "Jüri değerlendirmesi", name: j.user.name, body: `${games - done} oyunun değerlendirmesi eksik.`, link: `${process.env.APP_URL}/panel/${ev.id}/juri` });
      count++;
    }
  }
  return count;
}
