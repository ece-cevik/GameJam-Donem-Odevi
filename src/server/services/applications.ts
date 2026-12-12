import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { AppError, forbidden, isUniqueViolation, notFound, rule } from "../errors";
import { queueEmail } from "../mail/outbox";
import { saveUpload } from "../storage";
import { rateLimit } from "../rate-limit";
import { requireOrganizer, type Principal } from "../auth/authz";
import { parseEventConfig } from "@/lib/event-config";
import { applicationSchema, fieldErrors } from "@/lib/validation";
import { CATEGORY_LABEL } from "@/lib/phase";

function validateCustom(cfgFields: ReturnType<typeof parseEventConfig>["customFields"], raw: Record<string, unknown>) {
  const out: Record<string, string> = {};
  const errs: Record<string, string[]> = {};
  for (const f of cfgFields) {
    const v = typeof raw[f.key] === "string" ? (raw[f.key] as string).trim() : "";
    if (!v) {
      if (f.required) errs[`extra.${f.key}`] = ["Bu alan zorunlu"];
      continue;
    }
    if (v.length > (f.type === "textarea" ? 2000 : 300)) errs[`extra.${f.key}`] = ["Çok uzun"];
    else if (f.type === "select" && !f.options?.includes(v)) errs[`extra.${f.key}`] = ["Geçersiz seçim"];
    else if (f.type === "url" && !/^https:\/\/[^\s]+$/i.test(v)) errs[`extra.${f.key}`] = ["https:// ile başlayan bağlantı girin"];
    else out[f.key] = v;
  }
  return { out, errs };
}

/**
 * Başvuru oluşturma / güncelleme. Kurallar:
 *  - Yalnızca başvuru tarihleri içinde
 *  - Kullanıcının e-postası doğrulanmış izinli üniversite alan adında olmalı
 *  - Etkinlik başına öğrenci no / e-posta / kullanıcı tekil (DB unique) → mükerrer başvuru engellenir
 *  - Önceki etkinliklerde reddedilmiş öğrenci otomatik işaretlenir
 */
export async function submitApplication(
  userId: string,
  eventId: string,
  form: Record<string, unknown>,
  transcript: File | null,
  extraRaw: Record<string, unknown>,
) {
  await rateLimit(`apply:${userId}`, 20, 3600);
  const [user, ev] = await Promise.all([db.user.findUniqueOrThrow({ where: { id: userId } }), db.event.findUnique({ where: { id: eventId } })]);
  if (!ev || ev.status !== "PUBLISHED") throw notFound("Etkinlik bulunamadı.");
  const now = new Date();
  if (now < ev.applicationStart || now > ev.applicationEnd) throw rule("Başvuru dönemi dışında işlem yapılamaz.");
  const cfg = parseEventConfig(ev.config);
  if (!user.emailVerifiedAt || !cfg.allowedEmailDomains.includes(user.email.split("@")[1] ?? "")) {
    throw forbidden("Başvuru için doğrulanmış BAÜN üniversite e-postası gerekli.");
  }

  const parsed = applicationSchema.safeParse(form);
  const errs: Record<string, string[]> = parsed.success ? {} : fieldErrors(parsed.error);
  const { out: extra, errs: cErrs } = validateCustom(cfg.customFields, extraRaw);
  Object.assign(errs, cErrs);
  if (parsed.success) {
    for (const k of Object.keys(cfg.requiredOptional) as (keyof typeof cfg.requiredOptional)[]) {
      if (cfg.requiredOptional[k] && !parsed.data[k]) errs[k] = ["Bu etkinlik için zorunlu"];
    }
  }
  const existing = await db.application.findUnique({ where: { eventId_userId: { eventId, userId } } });
  if (!existing && !transcript) errs.transcript = ["Transkript (PDF) zorunlu"];
  if (Object.keys(errs).length || !parsed.success) throw new AppError("VALIDATION", "Lütfen işaretli alanları düzeltin.", errs);
  const d = parsed.data;

  const dept = await db.department.findUnique({ where: { id: d.departmentId }, include: { faculty: true } });
  if (!dept || !dept.isActive || !dept.faculty.isActive) throw new AppError("VALIDATION", "Geçersiz bölüm.", { departmentId: ["Listeden seçin"] });

  if (existing && existing.status !== "SUBMITTED") throw rule("Değerlendirmesi tamamlanmış başvuru güncellenemez.");

  // Mükerrer kontrolü (dostça mesaj için); asıl garanti DB unique kısıtıdır
  const dup = await db.application.findFirst({ where: { eventId, studentNo: d.studentNo, NOT: { userId } } });
  if (dup) throw new AppError("CONFLICT", "Bu öğrenci numarasıyla bu etkinliğe zaten başvuru yapılmış.", { studentNo: ["Mükerrer başvuru"] });

  const transcriptFile = transcript ? await saveUpload(transcript, { purpose: "TRANSCRIPT", ownerId: userId, eventId, maxMbOverride: cfg.transcriptMaxMb }) : null;

  const priorRejected =
    (await db.application.count({
      where: { eventId: { not: eventId }, status: { in: ["REJECTED", "WAITLISTED"] }, OR: [{ studentNo: d.studentNo }, { email: user.email }] },
    })) > 0;

  const data = {
    fullName: d.fullName,
    studentNo: d.studentNo,
    phone: d.phone,
    departmentId: d.departmentId,
    classYear: d.classYear,
    gpa: d.gpa,
    category: d.category,
    github: d.github ?? null,
    portfolio: d.portfolio ?? null,
    experience: d.experience ?? null,
    tools: d.tools ?? null,
    motivation: d.motivation ?? null,
    extra,
    priorRejected,
  };
  try {
    if (existing) {
      const updated = await db.application.update({
        where: { id: existing.id },
        data: { ...data, ...(transcriptFile ? { transcriptFileId: transcriptFile.id, studentVerified: false } : {}), ...(d.github !== existing.github ? { githubData: undefined, githubFetchedAt: null } : {}) },
      });
      await audit({ actorId: userId, action: "application.update", entityType: "Application", entityId: existing.id, eventId });
      return updated;
    }
    const app = await db.$transaction(async (tx) => {
      const app = await tx.application.create({ data: { ...data, eventId, userId, email: user.email, transcriptFileId: transcriptFile!.id } });
      await tx.user.update({ where: { id: userId }, data: { name: d.fullName, phone: d.phone } });
      await queueEmail(user.email, "application_received", {
        name: d.fullName, event: ev.name, category: CATEGORY_LABEL[d.category], link: `${process.env.APP_URL}/basvuru/${ev.slug}`,
      }, { type: "Application", id: "new" }, tx);
      return app;
    });
    await audit({ actorId: userId, action: "application.create", entityType: "Application", entityId: app.id, eventId });
    return app;
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError("CONFLICT", "Bu etkinliğe zaten başvurunuz var (mükerrer başvuru engellendi).");
    throw e;
  }
}

export async function withdrawApplication(userId: string, applicationId: string) {
  const app = await db.application.findUnique({ where: { id: applicationId } });
  if (!app || app.userId !== userId) throw notFound();
  if (!["SUBMITTED", "WAITLISTED"].includes(app.status)) throw rule("Bu aşamada başvuru geri çekilemez.");
  await db.application.update({ where: { id: app.id }, data: { status: "WITHDRAWN" } });
}

// ───────────── Değerlendirme ─────────────

export async function saveReview(p: Principal, applicationId: string, scoresRaw: Record<string, unknown>, note?: string) {
  const app = await db.application.findUnique({ where: { id: applicationId } });
  if (!app) throw notFound();
  await requireOrganizer(p, app.eventId);
  const criteria = await db.selectionCriterion.findMany({ where: { eventId: app.eventId } });
  if (!criteria.length) throw rule("Önce değerlendirme kriterlerini tanımlayın.");
  const scores: Record<string, number> = {};
  let total = 0;
  for (const c of criteria) {
    const v = Number(scoresRaw[c.id]);
    if (!Number.isFinite(v) || v < 0 || v > c.maxScore) throw new AppError("VALIDATION", `"${c.name}" puanı 0-${c.maxScore} arasında olmalı.`);
    scores[c.id] = v;
    total += (v / c.maxScore) * c.weight;
  }
  const privateNote = note ? z.string().max(2000).parse(note) : null;
  await db.review.upsert({
    where: { applicationId_reviewerId: { applicationId, reviewerId: p.id } },
    create: { applicationId, reviewerId: p.id, scores, total, privateNote },
    update: { scores, total, privateNote },
  });
}

export async function setStudentVerified(p: Principal, applicationId: string, verified: boolean) {
  const app = await db.application.findUnique({ where: { id: applicationId } });
  if (!app) throw notFound();
  await requireOrganizer(p, app.eventId);
  await db.application.update({ where: { id: applicationId }, data: { studentVerified: verified } });
  await audit({ actorId: p.id, action: "application.student_verified", entityType: "Application", entityId: applicationId, eventId: app.eventId, meta: { verified } });
}

export type RankedApplication = Awaited<ReturnType<typeof rankApplications>>[number];

/** Puan sıralaması: organizatör ortalaması + sınıf önceliği + önceki ret önceliği (hepsi ayarlanabilir) */
export async function rankApplications(eventId: string, filter: { category?: "PROGRAMMER" | "DESIGNER"; status?: string; q?: string; classYear?: number; facultyId?: string } = {}) {
  const ev = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const cfg = parseEventConfig(ev.config);
  const apps = await db.application.findMany({
    where: {
      eventId,
      ...(filter.category ? { category: filter.category } : {}),
      ...(filter.status ? { status: filter.status as never } : {}),
      ...(filter.classYear ? { classYear: filter.classYear } : {}),
      ...(filter.facultyId ? { department: { facultyId: filter.facultyId } } : {}),
      ...(filter.q ? { OR: [{ fullName: { contains: filter.q, mode: "insensitive" } }, { studentNo: { contains: filter.q } }] } : {}),
    },
    include: { reviews: { select: { total: true, reviewerId: true } }, department: { include: { faculty: true } } },
  });
  return apps
    .map((a) => {
      const avg = a.reviews.length ? a.reviews.reduce((s, r) => s + Number(r.total), 0) / a.reviews.length : 0;
      const bonus = (cfg.selection.classYearBonus[String(a.classYear)] ?? 0) + (a.priorRejected ? cfg.selection.priorRejectedBonus : 0);
      return { ...a, avgScore: Math.round(avg * 100) / 100, bonus, finalScore: Math.round((avg + bonus) * 100) / 100 };
    })
    .sort((x, y) => y.finalScore - x.finalScore || Number(y.gpa) - Number(x.gpa) || x.createdAt.getTime() - y.createdAt.getTime());
}

// ───────────── Kabul / ret ─────────────

/**
 * Kabul: kontenjan kontrolü etkinlik satırı FOR UPDATE ile kilitlenerek yapılır;
 * son kontenjan için iki eş zamanlı kabul kotayı aşamaz. Hesap + aktivasyon e-postası
 * aynı transaction'da outbox'a yazılır (SMTP hatası kabul kaydını bozmaz).
 */
export async function acceptApplication(p: Principal, applicationId: string, reason?: string) {
  const app0 = await db.application.findUnique({ where: { id: applicationId } });
  if (!app0) throw notFound();
  await requireOrganizer(p, app0.eventId);
  const { issueToken } = await import("./auth");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${app0.eventId} FOR UPDATE`;
    const app = await tx.application.findUniqueOrThrow({ where: { id: applicationId }, include: { event: true, user: true } });
    if (!["SUBMITTED", "WAITLISTED", "EXPIRED"].includes(app.status)) throw rule("Bu başvuru kabul edilebilir durumda değil.");
    const quota = app.category === "PROGRAMMER" ? app.event.programmerQuota : app.event.designerQuota;
    const used = await tx.application.count({ where: { eventId: app.eventId, category: app.category, status: { in: ["INVITED", "CONFIRMED"] } } });
    if (used >= quota) throw rule(`${CATEGORY_LABEL[app.category]} kontenjanı dolu (${used}/${quota}).`);
    const inviteExpiresAt = new Date(Date.now() + app.event.confirmDays * 864e5);
    await tx.application.update({ where: { id: app.id }, data: { status: "INVITED", inviteExpiresAt, decidedAt: new Date(), decisionReason: reason ?? null } });
    // Hesap otomatik hazırlanır: şifre aktivasyon bağlantısıyla belirlenir (tek kullanımlık, süreli)
    let link = `${process.env.APP_URL}/basvuru/${app.event.slug}`;
    if (!app.user.passwordHash) {
      const { token } = await issueToken("ACTIVATION", app.user.email, app.user.id);
      link = `${process.env.APP_URL}/aktivasyon?t=${encodeURIComponent(token)}`;
    }
    await queueEmail(app.user.email, "acceptance", {
      name: app.fullName, event: app.event.name, link, hours: "72",
      deadline: new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(inviteExpiresAt),
    }, { type: "Application", id: app.id }, tx);
    await audit({ actorId: p.id, action: "application.accept", entityType: "Application", entityId: app.id, eventId: app.eventId, meta: { reason: reason ?? null } }, tx);
  }, { timeout: 15000 });
}

export async function decideApplication(p: Principal, applicationId: string, decision: "REJECTED" | "WAITLISTED", reason: string) {
  const app = await db.application.findUnique({ where: { id: applicationId }, include: { event: true } });
  if (!app) throw notFound();
  await requireOrganizer(p, app.eventId);
  const r = z.string().trim().min(3, "Gerekçe gerekli").max(500).parse(reason);
  if (!["SUBMITTED", "WAITLISTED"].includes(app.status)) throw rule("Bu başvurunun durumu değiştirilemez.");
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: app.id }, data: { status: decision, decidedAt: new Date(), decisionReason: r } });
    await queueEmail(app.email, decision === "REJECTED" ? "rejected" : "waitlisted", { name: app.fullName, event: app.event.name }, { type: "Application", id: app.id }, tx);
    await audit({ actorId: p.id, action: `application.${decision.toLowerCase()}`, entityType: "Application", entityId: app.id, eventId: app.eventId, meta: { reason: r } }, tx);
  });
}

/** Katılımcı onayı/reddi (yalnızca başvuru sahibi, süre içinde) */
export async function respondInvite(userId: string, applicationId: string, accept: boolean) {
  return db.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id: applicationId } });
    if (!app || app.userId !== userId) throw notFound();
    if (app.status !== "INVITED") throw rule("Yanıt verilebilecek bir davet yok.");
    if (!app.inviteExpiresAt || app.inviteExpiresAt < new Date()) throw rule("Davetin onay süresi dolmuş.");
    await tx.application.update({ where: { id: app.id }, data: { status: accept ? "CONFIRMED" : "DECLINED" } });
    if (accept) {
      await tx.eventRole.upsert({
        where: { userId_eventId_role: { userId, eventId: app.eventId, role: "PARTICIPANT" } },
        create: { userId, eventId: app.eventId, role: "PARTICIPANT" },
        update: { revokedAt: null },
      });
    }
    await audit({ actorId: userId, action: accept ? "invite.confirm" : "invite.decline", entityType: "Application", entityId: app.id, eventId: app.eventId }, tx);
  });
}

/** Zamanlanmış iş: süresi dolan davetleri kapatır ve sıradaki yedek adayı davet eder. */
export async function expireInvitesAndPromote(systemActorId: string | null = null) {
  const expired = await db.application.findMany({ where: { status: "INVITED", inviteExpiresAt: { lt: new Date() } } });
  for (const app of expired) {
    await db.application.update({ where: { id: app.id }, data: { status: "EXPIRED" } });
    await audit({ actorId: systemActorId, action: "invite.expired", entityType: "Application", entityId: app.id, eventId: app.eventId });
    const next = (await rankApplications(app.eventId, { category: app.category, status: "WAITLISTED" }))[0];
    if (next) {
      try {
        await acceptApplication({ id: systemActorId ?? "system", isSystemAdmin: true }, next.id, "Otomatik yedek daveti (boş kontenjan)");
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
      }
    }
  }
  return expired.length;
}

/** GitHub API: kısa zaman aşımı; servis kesintisinde sistem çalışmaya devam eder. */
export async function refreshGithub(p: Principal, applicationId: string) {
  const app = await db.application.findUnique({ where: { id: applicationId } });
  if (!app) throw notFound();
  await requireOrganizer(p, app.eventId);
  if (!app.github) throw rule("Başvuruda GitHub kullanıcı adı yok.");
  const data = await fetchGithubSummary(app.github);
  await db.application.update({ where: { id: app.id }, data: { githubData: data, githubFetchedAt: new Date() } });
  return data;
}

export async function fetchGithubSummary(username: string, fetcher: typeof fetch = fetch) {
  if (!/^[a-zA-Z0-9-]{1,39}$/.test(username)) return { ok: false, error: "Geçersiz kullanıcı adı" };
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "gamejam-platform" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const signal = AbortSignal.timeout(5000);
    const [u, r] = await Promise.all([
      fetcher(`https://api.github.com/users/${username}`, { headers, signal }),
      fetcher(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`, { headers, signal }),
    ]);
    if (!u.ok) return { ok: false, error: `GitHub yanıtı: ${u.status}` };
    const user = (await u.json()) as { public_repos?: number; followers?: number; created_at?: string };
    const repos = r.ok ? ((await r.json()) as { name: string; language: string | null; stargazers_count: number; fork: boolean; pushed_at: string }[]) : [];
    const langs: Record<string, number> = {};
    for (const x of repos) if (x.language && !x.fork) langs[x.language] = (langs[x.language] ?? 0) + 1;
    return {
      ok: true,
      publicRepos: user.public_repos ?? 0,
      followers: user.followers ?? 0,
      since: user.created_at ?? null,
      stars: repos.reduce((s, x) => s + (x.stargazers_count || 0), 0),
      languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 6),
      recent: repos.filter((x) => !x.fork).slice(0, 5).map((x) => ({ name: x.name, language: x.language, pushedAt: x.pushed_at })),
    };
  } catch {
    return { ok: false, error: "GitHub şu anda erişilemiyor; değerlendirme manuel devam edebilir." };
  }
}
