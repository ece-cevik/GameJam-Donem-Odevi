import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { AppError, forbidden, isUniqueViolation, notFound, rule } from "../errors";
import { rateLimit } from "../rate-limit";
import { hasEventRole, requireEventRole, requireOrganizer, type Principal } from "../auth/authz";
import { requireTeamAccess } from "./teams";
import { hmac, safeEqual } from "../crypto";

const PLAY_TTL_MS = 6 * 3600_000;
/** Oyun dosyaları için imzalı erişim jetonu (sürüm + bitiş zamanı) */
export function playToken(versionId: string, now = Date.now()) {
  const exp = now + PLAY_TTL_MS;
  return `${versionId}.${exp}.${hmac(`play:${versionId}:${exp}`)}`;
}
export function verifyPlayToken(token: string, now = Date.now()): string | null {
  const m = /^([a-z0-9]{10,40})\.(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m || Number(m[2]) < now) return null;
  return safeEqual(m[3]!, hmac(`play:${m[1]}:${m[2]}`)) ? m[1]! : null;
}
import { fieldErrors, optionalUrl } from "@/lib/validation";

// ───────────── Tema açıklama ─────────────

/** Tema yalnızca açıklanma zamanı geldiğinde döner; öncesinde organizatör dışında kimse okuyamaz. */
export async function readJamTheme(p: Principal | null, eventId: string, now = new Date()) {
  const ev = await db.event.findUnique({ where: { id: eventId }, select: { jamTheme: true, themeRevealAt: true } });
  if (!ev) throw notFound();
  if (now >= ev.themeRevealAt) return { revealed: true as const, theme: ev.jamTheme, revealAt: ev.themeRevealAt };
  if (p && (await hasEventRole(p, eventId, ["ORGANIZER"]))) return { revealed: false as const, theme: ev.jamTheme, revealAt: ev.themeRevealAt, organizerPreview: true };
  return { revealed: false as const, theme: null, revealAt: ev.themeRevealAt };
}

// ───────────── Oyun teslimi ─────────────

export const gameVersionSchema = z.object({
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().min(20, "En az 20 karakter").max(5000),
  genre: z.string().trim().min(2).max(50),
  engine: z.string().trim().min(2).max(50),
  technologies: z.string().trim().max(300).default(""),
  videoUrl: optionalUrl,
  sourceUrl: optionalUrl,
  downloadUrl: optionalUrl,
  instructions: z.string().trim().min(5).max(3000),
  memberRoles: z.record(z.string(), z.string().trim().max(100)).default({}),
});

const slugify = (s: string) =>
  s.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "oyun";

/** Sürümlü teslim: her teslim yeni sürüm; son tarih sonrası (uzatma hariç) engellenir. */
export async function submitGameVersion(
  p: Principal,
  teamId: string,
  input: unknown,
  files: { coverFileId?: string; screenshotIds?: string[]; gameFileId?: string; html5Entry?: string | null },
  now = new Date(),
) {
  const { team, member } = await requireTeamAccess(p, teamId);
  if (!member) throw forbidden("Yalnızca takım üyeleri teslim yapabilir.");
  const parsed = gameVersionSchema.safeParse(input);
  if (!parsed.success) throw new AppError("VALIDATION", "Formu kontrol edin.", fieldErrors(parsed.error));
  const d = parsed.data;
  return db.$transaction(async (tx) => {
    // Event satırını kilitle: süre uzatma ile yarışan teslimler tutarlı değerlendirilir
    const [ev] = await tx.$queryRaw<{ jamStart: Date; jamEnd: Date }[]>`SELECT "jamStart", "jamEnd" FROM "Event" WHERE id = ${team.eventId} FOR UPDATE`;
    if (!ev) throw notFound();
    if (now < ev.jamStart) throw rule("Game Jam henüz başlamadı.");
    if (now > ev.jamEnd) throw rule("Teslim süresi doldu. Yeni sürüm yüklenemez.");
    let game = await tx.game.findUnique({ where: { teamId } });
    if (!game) {
      game = await tx.game.create({ data: { eventId: team.eventId, teamId, slug: `${slugify(d.title)}-${teamId.slice(-6)}` } });
    }
    const last = await tx.gameVersion.findFirst({ where: { gameId: game.id }, orderBy: { versionNo: "desc" } });
    const v = await tx.gameVersion.create({
      data: {
        gameId: game.id,
        versionNo: (last?.versionNo ?? 0) + 1,
        ...d,
        videoUrl: d.videoUrl ?? null,
        sourceUrl: d.sourceUrl ?? null,
        downloadUrl: d.downloadUrl ?? null,
        coverFileId: files.coverFileId ?? last?.coverFileId ?? null,
        screenshotIds: files.screenshotIds?.length ? files.screenshotIds : (last?.screenshotIds ?? []),
        gameFileId: files.gameFileId ?? last?.gameFileId ?? null,
        html5Entry: files.gameFileId ? (files.html5Entry ?? null) : (last?.html5Entry ?? null),
        submittedById: p.id,
      },
    });
    await audit({ actorId: p.id, action: "game.version_submitted", entityType: "GameVersion", entityId: v.id, eventId: team.eventId, meta: { versionNo: v.versionNo } }, tx);
    return v;
  });
}

export async function finalizeVersion(p: Principal, versionId: string, now = new Date()) {
  const v = await db.gameVersion.findUnique({ where: { id: versionId }, include: { game: { include: { event: true } } } });
  if (!v) throw notFound();
  const { member } = await requireTeamAccess(p, v.game.teamId);
  if (!member) throw forbidden();
  if (now > v.game.event.jamEnd) throw rule("Son tarih geçti; jüri sürümü değiştirilemez.");
  await db.game.update({ where: { id: v.gameId }, data: { finalVersionId: v.id } });
  await audit({ actorId: p.id, action: "game.finalized", entityType: "Game", entityId: v.gameId, eventId: v.game.eventId, meta: { versionNo: v.versionNo } });
}

/** Son tarih geçtiğinde kesinleştirilmemiş oyunlarda en son sürüm jüri sürümü olur (zamanlanmış iş). */
export async function autoFinalize(now = new Date()) {
  const games = await db.game.findMany({ where: { finalVersionId: null, event: { jamEnd: { lt: now } } }, include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } } });
  for (const g of games) if (g.versions[0]) await db.game.update({ where: { id: g.id }, data: { finalVersionId: g.versions[0].id } });
  return games.length;
}

export async function publishGame(p: Principal, gameId: string, publish: boolean) {
  const g = await db.game.findUnique({ where: { id: gameId } });
  if (!g) throw notFound();
  await requireOrganizer(p, g.eventId);
  if (publish && !g.finalVersionId) throw rule("Yayın için kesinleşmiş sürüm gerekli.");
  await db.game.update({ where: { id: gameId }, data: { publishedAt: publish ? new Date() : null } });
  await audit({ actorId: p.id, action: publish ? "game.publish" : "game.unpublish", entityType: "Game", entityId: gameId, eventId: g.eventId });
}

/** Oyun dosyasına erişim: yayınlanmışsa herkese; değilse takım, organizatör, jüri */
export async function canAccessGameVersion(p: Principal | null, versionId: string) {
  const v = await db.gameVersion.findUnique({ where: { id: versionId }, include: { game: { include: { team: { include: { members: true } } } } } });
  if (!v) return null;
  if (v.game.publishedAt && v.game.finalVersionId === v.id) return v;
  if (!p) return null;
  if (v.game.team.members.some((m) => m.userId === p.id)) return v;
  if (await hasEventRole(p, v.game.eventId, ["ORGANIZER", "JURY"])) return v;
  return null;
}

// ───────────── Jüri ─────────────

const criteriaSchema = z
  .array(
    z
      .object({ name: z.string().trim().min(2).max(80), minScore: z.number().int().min(0).max(100), maxScore: z.number().int().min(1).max(100), weight: z.number().int().min(1).max(100) })
      .refine((c) => c.maxScore > c.minScore, "En yüksek puan en düşükten büyük olmalı"),
  )
  .min(1)
  .max(15)
  .refine((cs) => cs.reduce((s, c) => s + c.weight, 0) === 100, "Ağırlıkların toplamı tam olarak 100 olmalı")
  .refine((cs) => new Set(cs.map((c) => c.name.toLocaleLowerCase("tr"))).size === cs.length, "Kriter adları benzersiz olmalı");

export async function setJuryCriteria(p: Principal, eventId: string, raw: unknown) {
  await requireOrganizer(p, eventId);
  const parsed = criteriaSchema.safeParse(raw);
  if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues.map((i) => i.message).join("; "));
  const submitted = await db.juryEvaluation.count({ where: { game: { eventId }, status: "SUBMITTED" } });
  if (submitted) throw rule("Onaylanmış değerlendirmeler varken kriterler değiştirilemez.");
  await db.$transaction(async (tx) => {
    await tx.juryEvaluation.deleteMany({ where: { game: { eventId }, status: "DRAFT" } });
    await tx.juryCriterion.deleteMany({ where: { eventId } });
    await tx.juryCriterion.createMany({ data: parsed.data.map((c, i) => ({ ...c, eventId, order: i })) });
    await audit({ actorId: p.id, action: "jury.criteria_set", entityType: "Event", entityId: eventId, eventId }, tx);
  });
}

export async function setSelectionCriteria(p: Principal, eventId: string, raw: unknown) {
  await requireOrganizer(p, eventId);
  const parsed = z
    .array(z.object({ name: z.string().trim().min(2).max(80), weight: z.number().int().min(1).max(100), maxScore: z.number().int().min(1).max(100) }))
    .min(1)
    .refine((cs) => cs.reduce((s, c) => s + c.weight, 0) === 100, "Ağırlıkların toplamı 100 olmalı")
    .safeParse(raw);
  if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues.map((i) => i.message).join("; "));
  if (await db.review.count({ where: { application: { eventId } } })) throw rule("Puanlama başladıktan sonra kriterler değiştirilemez.");
  await db.$transaction([db.selectionCriterion.deleteMany({ where: { eventId } }), db.selectionCriterion.createMany({ data: parsed.data.map((c, i) => ({ ...c, eventId, order: i })) })]);
}

/** Jüri yalnızca KENDİ değerlendirmesini oluşturur/düzenler; onaylanan (SUBMITTED) değerlendirme kilitlenir. */
export async function saveEvaluation(p: Principal, gameId: string, scoresRaw: Record<string, unknown>, feedback: string | undefined, submit: boolean) {
  const g = await db.game.findUnique({ where: { id: gameId } });
  if (!g) throw notFound();
  await requireEventRole(p, g.eventId, ["JURY"]);
  if (!g.finalVersionId) throw rule("Bu oyunun jüri sürümü henüz kesinleşmedi.");
  const criteria = await db.juryCriterion.findMany({ where: { eventId: g.eventId } });
  if (!criteria.length) throw rule("Jüri kriterleri tanımlanmamış.");
  const scores: Record<string, number> = {};
  let weighted = 0;
  for (const c of criteria) {
    const raw = scoresRaw[c.id];
    if ((raw === undefined || raw === "") && !submit) continue;
    const v = Number(raw);
    if (!Number.isInteger(v) || v < c.minScore || v > c.maxScore) throw new AppError("VALIDATION", `"${c.name}" puanı ${c.minScore}-${c.maxScore} arasında tam sayı olmalı.`);
    scores[c.id] = v;
    weighted += ((v - c.minScore) / (c.maxScore - c.minScore)) * c.weight;
  }
  const fb = feedback ? z.string().max(5000).parse(feedback) : null;
  await db.$transaction(async (tx) => {
    const existing = await tx.juryEvaluation.findUnique({ where: { gameId_juryId: { gameId, juryId: p.id } } });
    if (existing?.status === "SUBMITTED") throw rule("Onaylanmış değerlendirme değiştirilemez.");
    const data = { scores, feedback: fb, status: submit ? ("SUBMITTED" as const) : ("DRAFT" as const), weighted: submit ? Math.round(weighted * 100) / 100 : null, submittedAt: submit ? new Date() : null };
    // Koşullu güncelleme: eşzamanlı istekte de SUBMITTED kayıt ezilemez
    if (existing) {
      const r = await tx.juryEvaluation.updateMany({ where: { id: existing.id, juryId: p.id, status: "DRAFT" }, data });
      if (r.count !== 1) throw rule("Onaylanmış değerlendirme değiştirilemez.");
    } else {
      await tx.juryEvaluation.create({ data: { gameId, juryId: p.id, ...data } });
    }
    if (submit) await audit({ actorId: p.id, action: "jury.submitted", entityType: "Game", entityId: gameId, eventId: g.eventId }, tx);
  });
}

export async function juryProgress(p: Principal, eventId: string) {
  await requireOrganizer(p, eventId);
  const jury = await db.eventRole.findMany({ where: { eventId, role: "JURY", revokedAt: null }, include: { user: { select: { id: true, name: true } } } });
  const games = await db.game.findMany({ where: { eventId, finalVersionId: { not: null } }, select: { id: true } });
  const evals = await db.juryEvaluation.findMany({ where: { game: { eventId } }, select: { juryId: true, status: true } });
  return jury.map((j) => ({
    user: j.user,
    submitted: evals.filter((e) => e.juryId === j.userId && e.status === "SUBMITTED").length,
    drafts: evals.filter((e) => e.juryId === j.userId && e.status === "DRAFT").length,
    total: games.length,
  }));
}

/**
 * Nihai puan: onaylanmış değerlendirmelerin ortalaması.
 * Eşitlik kuralı: (1) en yüksek ağırlıklı kriterdeki ortalama, (2) onaylı jüri sayısı, (3) daha erken kesin teslim.
 */
export async function computeResults(eventId: string) {
  const criteria = await db.juryCriterion.findMany({ where: { eventId }, orderBy: { weight: "desc" } });
  const top = criteria[0];
  const games = await db.game.findMany({
    where: { eventId, finalVersionId: { not: null } },
    include: { evaluations: { where: { status: "SUBMITTED" } }, finalVersion: true, team: true, _count: { select: { votes: true } } },
  });
  return games
    .map((g) => {
      const n = g.evaluations.length;
      const avg = n ? g.evaluations.reduce((s, e) => s + Number(e.weighted), 0) / n : 0;
      const topAvg = n && top ? g.evaluations.reduce((s, e) => s + Number((e.scores as Record<string, number>)[top.id] ?? 0), 0) / n : 0;
      return { game: g, score: Math.round(avg * 100) / 100, topAvg, evalCount: n, votes: g._count.votes, finalAt: g.finalVersion!.createdAt };
    })
    .sort((a, b) => b.score - a.score || b.topAvg - a.topAvg || b.evalCount - a.evalCount || a.finalAt.getTime() - b.finalAt.getTime());
}

export async function publishAwards(p: Principal, eventId: string) {
  await requireOrganizer(p, eventId);
  const results = await computeResults(eventId);
  const cats = await db.awardCategory.findMany({ where: { eventId } });
  await db.$transaction(async (tx) => {
    await tx.award.deleteMany({ where: { category: { eventId } } });
    for (const c of cats) {
      if (c.kind === "JURY_RANK") {
        const ranked = results.filter((r) => r.evalCount > 0).slice(0, 3);
        await tx.award.createMany({ data: ranked.map((r, i) => ({ categoryId: c.id, gameId: r.game.id, rank: i + 1, score: r.score })) });
      } else if (c.kind === "PUBLIC_FAVORITE") {
        const fav = [...results].sort((a, b) => b.votes - a.votes || b.score - a.score)[0];
        if (fav && fav.votes > 0) await tx.award.create({ data: { categoryId: c.id, gameId: fav.game.id, rank: 1, score: fav.votes } });
      }
    }
    await audit({ actorId: p.id, action: "awards.publish", entityType: "Event", entityId: eventId, eventId }, tx);
  });
}

export async function setSpecialAward(p: Principal, categoryId: string, gameId: string) {
  const c = await db.awardCategory.findUnique({ where: { id: categoryId } });
  const g = await db.game.findUnique({ where: { id: gameId } });
  if (!c || !g || c.eventId !== g.eventId || c.kind !== "SPECIAL") throw notFound();
  await requireOrganizer(p, c.eventId);
  await db.award.deleteMany({ where: { categoryId } });
  await db.award.create({ data: { categoryId, gameId, rank: 1 } });
}

/** Sonuçlar planlanan zamandan önce organizatör dışındakilere gösterilmez */
export async function resultsVisible(p: Principal | null, eventId: string, now = new Date()) {
  const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  if (now >= ev.resultsAt) return true;
  return !!p && (await hasEventRole(p, eventId, ["ORGANIZER"]));
}

// ───────────── Halkın favorisi ─────────────

/**
 * Oy kuralları: giriş + doğrulanmış e-posta, kişi başı etkinlikte tek oy (DB unique),
 * kendi takımına oy yok, yalnızca oylama penceresinde, IP/kullanıcı hız sınırı.
 */
export async function castVote(p: Principal, gameId: string, ipHash: string, now = new Date()) {
  await rateLimit(`vote:ip:${ipHash}`, 30, 3600);
  const g = await db.game.findUnique({ where: { id: gameId }, include: { event: true, team: { include: { members: true } } } });
  if (!g || !g.publishedAt) throw notFound();
  const end = g.event.votingEnd ?? g.event.resultsAt;
  if (now < g.event.jamEnd || now > end) throw rule("Oylama şu anda açık değil.");
  const user = await db.user.findUniqueOrThrow({ where: { id: p.id } });
  if (!user.emailVerifiedAt && !user.passwordHash) throw forbidden("Oy vermek için doğrulanmış hesap gerekli.");
  if (g.team.members.some((m) => m.userId === p.id)) throw rule("Kendi takımınıza oy veremezsiniz.");
  try {
    await db.publicVote.create({ data: { eventId: g.eventId, gameId, userId: p.id } });
  } catch (e) {
    if (isUniqueViolation(e)) throw rule("Bu etkinlikte zaten oy kullandınız.");
    throw e;
  }
}
