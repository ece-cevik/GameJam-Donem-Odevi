import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { AppError, notFound, rule } from "../errors";
import { requireAdmin, requireOrganizer, type Principal } from "../auth/authz";
import { defaultEventConfig, eventConfigSchema, faqSchema, FONT_CHOICES } from "@/lib/event-config";
import { emailSchema, fieldErrors, hexColor } from "@/lib/validation";
import type { EventRoleType, Prisma } from "@/generated/prisma/client";

const dt = z.coerce.date();
export const eventSchema = z
  .object({
    name: z.string().trim().min(3).max(120),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,60}$/, "Yalnızca küçük harf, rakam ve tire"),
    year: z.coerce.number().int().min(2020).max(2100),
    description: z.string().trim().min(10).max(5000),
    location: z.string().trim().min(2).max(200),
    contactEmail: emailSchema,
    contactPhone: z.string().trim().max(30).optional().or(z.literal("")),
    rules: z.string().trim().max(10000).default(""),
    applicationStart: dt,
    applicationEnd: dt,
    confirmDays: z.coerce.number().int().min(1).max(30),
    trainingStart: dt,
    trainingEnd: dt,
    creativeDeadline: dt,
    jamStart: dt,
    jamEnd: dt,
    themeRevealAt: dt,
    resultsAt: dt,
    votingEnd: dt.optional(),
    programmerQuota: z.coerce.number().int().min(0).max(1000),
    designerQuota: z.coerce.number().int().min(0).max(1000),
  })
  .superRefine((e, ctx) => {
    const order: [keyof typeof e, keyof typeof e, string][] = [
      ["applicationStart", "applicationEnd", "Başvuru bitişi başlangıçtan sonra olmalı"],
      ["applicationEnd", "trainingStart", "Eğitim, başvurular kapandıktan sonra başlamalı"],
      ["trainingStart", "trainingEnd", "Eğitim bitişi başlangıçtan sonra olmalı"],
      ["trainingEnd", "jamStart", "Game Jam eğitimden sonra başlamalı"],
      ["jamStart", "jamEnd", "Teslim son tarihi Jam başlangıcından sonra olmalı"],
      ["jamEnd", "resultsAt", "Sonuçlar teslimden sonra açıklanmalı"],
    ];
    for (const [a, b, msg] of order) if ((e[a] as Date) >= (e[b] as Date)) ctx.addIssue({ code: "custom", path: [b], message: msg });
    if (e.themeRevealAt > e.jamStart) ctx.addIssue({ code: "custom", path: ["themeRevealAt"], message: "Tema en geç Jam başlangıcında açıklanmalı" });
  });

export async function createEvent(p: Principal, input: unknown, copyFromId?: string) {
  requireAdmin(p);
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) throw new AppError("VALIDATION", "Formu kontrol edin.", fieldErrors(parsed.error));
  const d = parsed.data;
  let config: Prisma.InputJsonValue = defaultEventConfig;
  let faq: Prisma.InputJsonValue = [];
  const source = copyFromId ? await db.event.findUnique({ where: { id: copyFromId }, include: { activeTheme: true, selectionCriteria: true, juryCriteria: true, awardCategories: true, certificateTemplates: true } }) : null;
  if (source) {
    config = source.config as Prisma.InputJsonValue;
    faq = source.faq as Prisma.InputJsonValue;
  }
  const ev = await db.$transaction(async (tx) => {
    const ev = await tx.event.create({
      data: { ...d, contactPhone: d.contactPhone || null, config, faq, copiedFromId: source?.id ?? null, status: "DRAFT" },
    });
    const t = source?.activeTheme;
    const theme = await tx.eventTheme.create({
      data: {
        eventId: ev.id,
        version: 1,
        primaryColor: t?.primaryColor ?? "#7c3aed",
        accentColor: t?.accentColor ?? "#22d3ee",
        bgColor: t?.bgColor ?? "#0b0b14",
        fontFamily: t?.fontFamily ?? "Space Grotesk",
        layout: t?.layout ?? "HERO_LEFT",
      },
    });
    await tx.event.update({ where: { id: ev.id }, data: { activeThemeId: theme.id } });
    if (source) {
      // Önceki ayarlardan kopyalama: kriterler, ödül kategorileri, sertifika şablonları
      await tx.selectionCriterion.createMany({ data: source.selectionCriteria.map(({ name, weight, maxScore, order }) => ({ eventId: ev.id, name, weight, maxScore, order })) });
      await tx.juryCriterion.createMany({ data: source.juryCriteria.map(({ name, weight, minScore, maxScore, order }) => ({ eventId: ev.id, name, weight, minScore, maxScore, order })) });
      await tx.awardCategory.createMany({ data: source.awardCategories.map(({ name, kind, prize }) => ({ eventId: ev.id, name, kind, prize })) });
      await tx.certificateTemplate.createMany({ data: source.certificateTemplates.map(({ type, title, body }) => ({ eventId: ev.id, type, title, body })) });
    }
    await tx.eventRole.create({ data: { eventId: ev.id, userId: p.id, role: "ORGANIZER" } });
    await audit({ actorId: p.id, action: "event.create", entityType: "Event", entityId: ev.id, eventId: ev.id, meta: { copiedFrom: source?.id ?? null } }, tx);
    return ev;
  });
  return ev;
}

export async function updateEvent(p: Principal, eventId: string, input: unknown) {
  await requireOrganizer(p, eventId);
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) throw new AppError("VALIDATION", "Formu kontrol edin.", fieldErrors(parsed.error));
  const ev = await db.event.findUnique({ where: { id: eventId } });
  if (!ev) throw notFound();
  if (ev.status === "ARCHIVED") throw rule("Arşivlenmiş etkinlik değiştirilemez.");
  const d = parsed.data;
  await db.event.update({ where: { id: eventId }, data: { ...d, contactPhone: d.contactPhone || null } });
  await audit({ actorId: p.id, action: "event.update", entityType: "Event", entityId: eventId, eventId, meta: { jamEnd: d.jamEnd.toISOString() } });
}

export async function setJamTheme(p: Principal, eventId: string, theme: string) {
  await requireOrganizer(p, eventId);
  const t = z.string().trim().min(2).max(200).parse(theme);
  await db.event.update({ where: { id: eventId }, data: { jamTheme: t } });
  await audit({ actorId: p.id, action: "event.jam_theme_set", entityType: "Event", entityId: eventId, eventId });
}

export async function extendJam(p: Principal, eventId: string, minutes: number) {
  await requireOrganizer(p, eventId);
  const m = z.number().int().min(5).max(48 * 60).parse(minutes);
  const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const jamEnd = new Date(ev.jamEnd.getTime() + m * 60_000);
  await db.event.update({ where: { id: eventId }, data: { jamEnd, resultsAt: ev.resultsAt < jamEnd ? new Date(jamEnd.getTime() + 3600_000) : ev.resultsAt } });
  await audit({ actorId: p.id, action: "event.jam_extended", entityType: "Event", entityId: eventId, eventId, meta: { minutes: m } });
}

export async function updateConfig(p: Principal, eventId: string, raw: unknown) {
  await requireOrganizer(p, eventId);
  const parsed = eventConfigSchema.safeParse(raw);
  if (!parsed.success) throw new AppError("VALIDATION", "Ayarlar geçersiz: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  await db.event.update({ where: { id: eventId }, data: { config: parsed.data } });
  await audit({ actorId: p.id, action: "event.config", entityType: "Event", entityId: eventId, eventId });
}

export async function updateFaq(p: Principal, eventId: string, raw: unknown) {
  await requireOrganizer(p, eventId);
  const faq = faqSchema.parse(raw);
  await db.event.update({ where: { id: eventId }, data: { faq } });
}

export async function setStatus(p: Principal, eventId: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
  await requireOrganizer(p, eventId);
  await db.event.update({ where: { id: eventId }, data: { status } });
  await audit({ actorId: p.id, action: "event.status", entityType: "Event", entityId: eventId, eventId, meta: { status } });
}

const themeSchema = z.object({
  primaryColor: hexColor,
  accentColor: hexColor,
  bgColor: hexColor,
  fontFamily: z.enum(FONT_CHOICES),
  layout: z.enum(["HERO_LEFT", "CENTERED", "SPLIT"]),
});

/** Yeni tema sürümü oluşturur; eski sürümler değişmez (arşiv sayfaları kendi temasını korur). */
export async function createThemeVersion(
  p: Principal,
  eventId: string,
  input: unknown,
  files: { logoFileId?: string; coverFileId?: string; bgFileId?: string },
  activate = true,
) {
  await requireOrganizer(p, eventId);
  const parsed = themeSchema.safeParse(input);
  if (!parsed.success) throw new AppError("VALIDATION", "Tema ayarları geçersiz.", fieldErrors(parsed.error));
  return db.$transaction(async (tx) => {
    const ev = await tx.event.findUniqueOrThrow({ where: { id: eventId }, include: { activeTheme: true } });
    const last = await tx.eventTheme.findFirst({ where: { eventId }, orderBy: { version: "desc" } });
    const theme = await tx.eventTheme.create({
      data: {
        eventId,
        version: (last?.version ?? 0) + 1,
        ...parsed.data,
        logoFileId: files.logoFileId ?? ev.activeTheme?.logoFileId ?? null,
        coverFileId: files.coverFileId ?? ev.activeTheme?.coverFileId ?? null,
        bgFileId: files.bgFileId ?? ev.activeTheme?.bgFileId ?? null,
      },
    });
    if (activate) await tx.event.update({ where: { id: eventId }, data: { activeThemeId: theme.id } });
    await audit({ actorId: p.id, action: "event.theme_version", entityType: "EventTheme", entityId: theme.id, eventId }, tx);
    return theme;
  });
}

export async function activateTheme(p: Principal, eventId: string, themeId: string) {
  await requireOrganizer(p, eventId);
  const t = await db.eventTheme.findUnique({ where: { id: themeId } });
  if (!t || t.eventId !== eventId) throw notFound();
  await db.event.update({ where: { id: eventId }, data: { activeThemeId: themeId } });
}

/** Etkinlik bazlı rol atama (birden fazla organizatör dahil). E-posta ile mevcut/yeni kullanıcı. */
export async function assignRole(p: Principal, eventId: string, emailRaw: string, name: string, role: EventRoleType) {
  await requireOrganizer(p, eventId);
  if (role === "PARTICIPANT") throw rule("Katılımcı rolü kabul süreciyle verilir.");
  const email = emailSchema.parse(emailRaw);
  const user = await db.user.upsert({ where: { email }, create: { email, name: z.string().trim().min(2).max(100).parse(name) }, update: {} });
  await db.eventRole.upsert({
    where: { userId_eventId_role: { userId: user.id, eventId, role } },
    create: { userId: user.id, eventId, role },
    update: { revokedAt: null },
  });
  await audit({ actorId: p.id, action: "role.assign", entityType: "User", entityId: user.id, eventId, meta: { role } });
  return user;
}

export async function revokeRole(p: Principal, eventId: string, userId: string, role: EventRoleType) {
  await requireOrganizer(p, eventId);
  if (role === "ORGANIZER") {
    const count = await db.eventRole.count({ where: { eventId, role: "ORGANIZER", revokedAt: null } });
    if (count <= 1) throw rule("Etkinlikte en az bir organizatör kalmalı.");
  }
  await db.eventRole.updateMany({ where: { eventId, userId, role }, data: { revokedAt: new Date() } });
  await audit({ actorId: p.id, action: "role.revoke", entityType: "User", entityId: userId, eventId, meta: { role } });
}

export async function setUserActive(p: Principal, userId: string, active: boolean) {
  requireAdmin(p);
  if (userId === p.id) throw rule("Kendi hesabınızı pasifleştiremezsiniz.");
  await db.user.update({ where: { id: userId }, data: { isActive: active } });
  if (!active) await db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit({ actorId: p.id, action: active ? "user.activate" : "user.deactivate", entityType: "User", entityId: userId });
}
