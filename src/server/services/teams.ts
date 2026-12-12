import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { AppError, forbidden, notFound, rule } from "../errors";
import { randomToken } from "../crypto";
import { hasEventRole, requireEventRole, requireOrganizer, type Principal } from "../auth/authz";
import { parseEventConfig } from "@/lib/event-config";
import { buildTeams, TeamRuleError, type Candidate, type TeamPlan } from "@/lib/team-builder";
import { hexColor } from "@/lib/validation";
import { rankApplications } from "./applications";

// ───────────── Yaratıcı girdiler ─────────────

export async function saveCreativeInput(p: Principal, eventId: string, raw: Record<string, unknown>) {
  await requireEventRole(p, eventId, ["PARTICIPANT"]);
  const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  if (new Date() > ev.creativeDeadline) throw rule("Yaratıcı girdi son tarihi geçti.");
  const cfg = parseEventConfig(ev.config);
  const values: Record<string, string> = {};
  const errs: Record<string, string[]> = {};
  for (const spec of cfg.creativeInputs) {
    const v = String(raw[spec.key] ?? "").trim();
    const r =
      spec.type === "color"
        ? hexColor.safeParse(v)
        : spec.type === "sentence"
          ? z.string().min(5, "En az 5 karakter").max(200).safeParse(v)
          : z.string().min(2, "En az 2 karakter").max(40).regex(/^[\p{L}\p{N} '-]+$/u, "Yalnızca harf/rakam").safeParse(v);
    if (!r.success) errs[spec.key] = r.error.issues.map((i) => i.message);
    else values[spec.key] = r.data;
  }
  if (Object.keys(errs).length) throw new AppError("VALIDATION", "Girdileri kontrol edin.", errs);
  await db.creativeInput.upsert({ where: { eventId_userId: { eventId, userId: p.id } }, create: { eventId, userId: p.id, values }, update: { values } });
}

/**
 * Görünürlük: herkes kendi girdisini görür. Takım oluşturulduktan sonra yalnızca aynı takımın
 * üyeleri birbirinin girdisini görebilir. Organizatör eksik girdi takibi için hepsini görür.
 */
export async function teamCreativeInputs(p: Principal, teamId: string) {
  const team = await db.team.findUnique({ where: { id: teamId }, include: { members: true } });
  if (!team) throw notFound();
  const isMember = team.members.some((m) => m.userId === p.id);
  if (!isMember && !(await hasEventRole(p, team.eventId, ["ORGANIZER"]))) throw forbidden();
  return db.creativeInput.findMany({
    where: { eventId: team.eventId, userId: { in: team.members.map((m) => m.userId) } },
    include: { user: { select: { name: true } } },
  });
}

export async function missingCreativeInputs(p: Principal, eventId: string) {
  await requireOrganizer(p, eventId);
  const parts = await db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", revokedAt: null }, include: { user: { select: { id: true, name: true, email: true } } } });
  const done = new Set((await db.creativeInput.findMany({ where: { eventId }, select: { userId: true } })).map((x) => x.userId));
  return { total: parts.length, missing: parts.filter((x) => !done.has(x.userId)).map((x) => x.user) };
}

// ───────────── Takım oluşturma ─────────────

async function candidates(eventId: string): Promise<Candidate[]> {
  const roles = await db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", revokedAt: null }, select: { userId: true } });
  const ranked = await rankApplications(eventId, { status: "CONFIRMED" });
  const ids = new Set(roles.map((r) => r.userId));
  return ranked.filter((a) => ids.has(a.userId)).map((a) => ({ userId: a.userId, name: a.fullName, category: a.category, score: a.finalScore }));
}

export async function previewTeams(p: Principal, eventId: string) {
  await requireOrganizer(p, eventId);
  const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const rules = parseEventConfig(ev.config).teams;
  const seed = randomToken(8);
  let plan: TeamPlan;
  try {
    plan = buildTeams(await candidates(eventId), rules, seed);
  } catch (e) {
    if (e instanceof TeamRuleError) throw rule(e.message);
    throw e;
  }
  const gen = await db.teamGeneration.create({ data: { eventId, seed, preview: plan, createdById: p.id } });
  return { generationId: gen.id, plan };
}

export async function commitTeams(p: Principal, eventId: string, generationId: string, reason?: string) {
  await requireOrganizer(p, eventId);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;
    const gen = await tx.teamGeneration.findUnique({ where: { id: generationId } });
    if (!gen || gen.eventId !== eventId) throw notFound();
    if (gen.committedAt) throw rule("Bu ön izleme zaten uygulandı.");
    const games = await tx.game.count({ where: { eventId } });
    if (games) throw rule("Oyun teslimi başlamış; takımlar toplu yeniden oluşturulamaz. Manuel değişiklik yapın.");
    const existing = await tx.team.count({ where: { eventId } });
    if (existing && !reason) throw rule("Takımları yeniden oluşturmak için gerekçe girin.");
    await tx.team.deleteMany({ where: { eventId } });
    const plan = gen.preview as unknown as TeamPlan;
    for (const t of plan.teams) {
      const team = await tx.team.create({ data: { eventId, name: t.name } });
      await tx.teamMember.createMany({ data: t.members.map((m) => ({ teamId: team.id, eventId, userId: m.userId, category: m.category })) });
      await tx.teamChange.create({ data: { teamId: team.id, action: "GENERATED", reason: reason ?? "İlk oluşturma", actorId: p.id } });
    }
    await tx.teamGeneration.update({ where: { id: gen.id }, data: { committedAt: new Date(), reason: reason ?? null } });
    await audit({ actorId: p.id, action: "teams.commit", entityType: "TeamGeneration", entityId: gen.id, eventId, meta: { reason: reason ?? null } }, tx);
  });
}

export async function moveMember(p: Principal, eventId: string, userId: string, toTeamId: string, reason: string) {
  await requireOrganizer(p, eventId);
  const r = z.string().trim().min(3, "Gerekçe gerekli").max(300).parse(reason);
  await db.$transaction(async (tx) => {
    const m = await tx.teamMember.findUnique({ where: { eventId_userId: { eventId, userId } } });
    const to = await tx.team.findUnique({ where: { id: toTeamId } });
    if (!m || !to || to.eventId !== eventId) throw notFound();
    await tx.teamMember.update({ where: { id: m.id }, data: { teamId: toTeamId } });
    await tx.teamChange.create({ data: { teamId: m.teamId, action: "MEMBER_OUT", userId, reason: r, actorId: p.id } });
    await tx.teamChange.create({ data: { teamId: toTeamId, action: "MEMBER_IN", userId, reason: r, actorId: p.id } });
    await audit({ actorId: p.id, action: "teams.move", entityType: "TeamMember", entityId: m.id, eventId, meta: { from: m.teamId, to: toTeamId, reason: r } }, tx);
  });
}

/** Katılımcı ayrıldığında: takım üyeliği silinir ve katılımcı rolü iptal edilir → tüm takım/teslim yetkileri anında kalkar */
export async function removeParticipant(p: Principal, eventId: string, userId: string, reason: string) {
  await requireOrganizer(p, eventId);
  const r = z.string().trim().min(3).max(300).parse(reason);
  await db.$transaction(async (tx) => {
    const m = await tx.teamMember.findUnique({ where: { eventId_userId: { eventId, userId } } });
    if (m) {
      await tx.teamMember.delete({ where: { id: m.id } });
      await tx.teamChange.create({ data: { teamId: m.teamId, action: "MEMBER_LEFT", userId, reason: r, actorId: p.id } });
    }
    await tx.eventRole.updateMany({ where: { eventId, userId, role: "PARTICIPANT" }, data: { revokedAt: new Date() } });
    await tx.application.updateMany({ where: { eventId, userId, status: "CONFIRMED" }, data: { status: "WITHDRAWN", decisionReason: r } });
    await audit({ actorId: p.id, action: "participant.removed", entityType: "User", entityId: userId, eventId, meta: { reason: r } }, tx);
  });
}

export async function addToTeam(p: Principal, eventId: string, userId: string, teamId: string, reason: string) {
  await requireOrganizer(p, eventId);
  const r = z.string().trim().min(3).max(300).parse(reason);
  const app = await db.application.findUnique({ where: { eventId_userId: { eventId, userId } } });
  if (!app || app.status !== "CONFIRMED") throw rule("Yalnızca katılımı onaylanmış kişiler eklenebilir.");
  const team = await db.team.findUnique({ where: { id: teamId } });
  if (!team || team.eventId !== eventId) throw notFound();
  await db.teamMember.create({ data: { teamId, eventId, userId, category: app.category } });
  await db.teamChange.create({ data: { teamId, action: "MEMBER_IN", userId, reason: r, actorId: p.id } });
}

// ───────────── Takım çalışma alanı ─────────────

/** Takım üyesi mi? Üyelik her istekte DB'den okunur; ayrılan üye anında erişimini kaybeder. */
export async function requireTeamAccess(p: Principal, teamId: string, opts: { staff?: boolean } = {}) {
  const team = await db.team.findUnique({ where: { id: teamId }, include: { members: true } });
  if (!team) throw notFound();
  const member = team.members.some((m) => m.userId === p.id);
  if (member) {
    // Katılımcı rolü iptal edildiyse üyelik de geçersizdir
    if (!(await hasEventRole(p, team.eventId, ["PARTICIPANT"]))) throw forbidden();
    return { team, member: true };
  }
  const roles = opts.staff ? (["ORGANIZER", "INSTRUCTOR", "ASSISTANT"] as const) : (["ORGANIZER"] as const);
  if (await hasEventRole(p, team.eventId, [...roles])) return { team, member: false };
  throw forbidden();
}

export async function myTeam(userId: string, eventId: string) {
  const m = await db.teamMember.findUnique({ where: { eventId_userId: { eventId, userId } } });
  return m?.teamId ?? null;
}

export async function updateTeamProfile(p: Principal, teamId: string, input: { name: string; bio?: string; githubRepo?: string }, logoFileId?: string) {
  const { team, member } = await requireTeamAccess(p, teamId);
  if (!member && !(await hasEventRole(p, team.eventId, ["ORGANIZER"]))) throw forbidden();
  const d = z
    .object({
      name: z.string().trim().min(2).max(50),
      bio: z.string().trim().max(1000).optional(),
      githubRepo: z.preprocess((v) => (v ? v : undefined), z.string().trim().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/, "https://github.com/kullanici/depo biçiminde olmalı").optional()),
    })
    .parse(input);
  await db.team.update({ where: { id: teamId }, data: { name: d.name, bio: d.bio ?? null, githubRepo: d.githubRepo ?? null, ...(logoFileId ? { logoFileId } : {}) } });
}

export async function addTask(p: Principal, teamId: string, title: string, assigneeId?: string) {
  const { team } = await requireTeamAccess(p, teamId);
  if (assigneeId && !team.members.some((m) => m.userId === assigneeId)) throw rule("Görev yalnızca takım üyesine atanabilir.");
  await db.teamTask.create({ data: { teamId, title: z.string().trim().min(2).max(200).parse(title), assigneeId: assigneeId || null } });
}

export async function setTaskStatus(p: Principal, taskId: string, status: "TODO" | "DOING" | "DONE") {
  const t = await db.teamTask.findUnique({ where: { id: taskId } });
  if (!t) throw notFound();
  await requireTeamAccess(p, t.teamId);
  await db.teamTask.update({ where: { id: taskId }, data: { status: z.enum(["TODO", "DOING", "DONE"]).parse(status) } });
}

export async function addDevlog(p: Principal, teamId: string, title: string, body: string) {
  const { member } = await requireTeamAccess(p, teamId);
  if (!member) throw forbidden("Devlog yalnızca takım üyeleri tarafından yazılabilir.");
  await db.devlog.create({ data: { teamId, authorId: p.id, title: z.string().trim().min(2).max(150).parse(title), body: z.string().trim().min(5).max(10000).parse(body) } });
}

export async function createSupport(p: Principal, teamId: string, title: string, body: string) {
  const { member } = await requireTeamAccess(p, teamId);
  if (!member) throw forbidden();
  const s = await db.supportRequest.create({ data: { teamId, createdById: p.id, title: z.string().trim().min(3).max(150).parse(title), body: z.string().trim().min(5).max(4000).parse(body) } });
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  const staff = await db.eventRole.findMany({ where: { eventId: team.eventId, role: { in: ["INSTRUCTOR", "ASSISTANT"] }, revokedAt: null }, select: { userId: true } });
  if (staff.length) await db.notification.createMany({ data: staff.map((x) => ({ userId: x.userId, title: "Yeni destek talebi", body: `${team.name}: ${s.title}`, link: `/panel/${team.eventId}/destek` })) });
}

export async function updateSupport(p: Principal, supportId: string, status: "OPEN" | "IN_PROGRESS" | "RESOLVED", response?: string) {
  const s = await db.supportRequest.findUnique({ where: { id: supportId }, include: { team: true } });
  if (!s) throw notFound();
  await requireEventRole(p, s.team.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
  await db.supportRequest.update({ where: { id: supportId }, data: { status, assignedToId: p.id, response: response?.slice(0, 4000) || s.response } });
  await db.notification.create({ data: { userId: s.createdById, title: "Destek talebiniz güncellendi", body: s.title, link: `/panel/${s.team.eventId}/takim` } });
}
