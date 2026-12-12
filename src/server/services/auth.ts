import "server-only";
import { db } from "../db";
import { randomToken, sha256 } from "../crypto";
import { AppError, rule } from "../errors";
import { rateLimit } from "../rate-limit";
import { audit } from "../audit";
import { burnTime, hashPassword, verifyPassword } from "../auth/password";
import { queueEmail } from "../mail/outbox";
import { emailSchema, passwordSchema } from "@/lib/validation";
import type { AuthTokenType } from "@/generated/prisma/client";

const TTL_MIN: Record<AuthTokenType, number> = { EMAIL_LOGIN: 20, PASSWORD_RESET: 30, ACTIVATION: 72 * 60 };
const GENERIC_LOGIN_ERROR = "E-posta veya şifre hatalı.";

export async function issueToken(type: AuthTokenType, email: string, userId: string | null) {
  const token = randomToken(32);
  // Aynı türdeki eski kullanılmamış bağlantılar geçersiz kılınır
  await db.authToken.updateMany({ where: { email, type, usedAt: null }, data: { usedAt: new Date() } });
  await db.authToken.create({
    data: { type, email, userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TTL_MIN[type] * 60_000) },
  });
  return { token, minutes: TTL_MIN[type] };
}

/** Tek kullanımlık: usedAt=null koşuluyla atomik güncelleme → yarış durumunda bile yalnızca bir kez tüketilir */
export async function consumeToken(type: AuthTokenType, token: string) {
  if (!token || token.length > 100) throw rule("Bağlantı geçersiz.");
  const hash = sha256(token);
  const t = await db.authToken.findUnique({ where: { tokenHash: hash } });
  if (!t || t.type !== type) throw rule("Bağlantı geçersiz.");
  if (t.usedAt) throw rule("Bu bağlantı daha önce kullanılmış.");
  if (t.expiresAt < new Date()) throw rule("Bağlantının süresi dolmuş. Lütfen yeni bağlantı isteyin.");
  const r = await db.authToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
  if (r.count !== 1) throw rule("Bu bağlantı daha önce kullanılmış.");
  return t;
}

export async function peekToken(type: AuthTokenType, token: string) {
  if (!token || token.length > 100) return null;
  const t = await db.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!t || t.type !== type || t.usedAt || t.expiresAt < new Date()) return null;
  return t;
}

export async function login(emailRaw: string, password: string, ipHash: string) {
  const email = emailSchema.parse(emailRaw);
  await rateLimit(`login:ip:${ipHash}`, 20, 15 * 60);
  await rateLimit(`login:email:${email}`, 8, 15 * 60);
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    await burnTime(password);
    throw new AppError("UNAUTHENTICATED", GENERIC_LOGIN_ERROR);
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError("RATE_LIMITED", "Hesap çok sayıda hatalı deneme nedeniyle geçici olarak kilitlendi. 15 dakika sonra tekrar deneyin.");
  }
  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    const failed = user.failedLogins + 1;
    await db.user.update({
      where: { id: user.id },
      data: { failedLogins: failed >= 5 ? 0 : failed, lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60_000) : null },
    });
    await audit({ actorId: null, action: "auth.login_failed", entityType: "User", entityId: user.id });
    throw new AppError("UNAUTHENTICATED", GENERIC_LOGIN_ERROR);
  }
  if (!user.isActive) throw new AppError("FORBIDDEN", "Hesabınız pasif durumda. Organizatörle iletişime geçin.");
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await audit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id });
  return user;
}

/** Başvuru sahibi: üniversite e-postasına tek kullanımlık doğrulama bağlantısı */
export async function requestApplicantLink(emailRaw: string, eventId: string, ipHash: string) {
  const email = emailSchema.parse(emailRaw);
  await rateLimit(`maillink:ip:${ipHash}`, 10, 60 * 60);
  await rateLimit(`maillink:email:${email}`, 3, 15 * 60);
  const ev = await db.event.findUnique({ where: { id: eventId } });
  if (!ev || ev.status !== "PUBLISHED") throw rule("Etkinlik bulunamadı.");
  const { parseEventConfig } = await import("@/lib/event-config");
  const cfg = parseEventConfig(ev.config);
  const domain = email.split("@")[1] ?? "";
  if (!cfg.allowedEmailDomains.includes(domain)) {
    throw new AppError("VALIDATION", `Yalnızca BAÜN öğrencileri başvurabilir. Lütfen @${cfg.allowedEmailDomains.join(" / @")} uzantılı üniversite e-postanızı kullanın.`, {
      email: ["Üniversite e-postası gerekli"],
    });
  }
  const { token, minutes } = await issueToken("EMAIL_LOGIN", email, null);
  const link = `${process.env.APP_URL}/dogrula?t=${encodeURIComponent(token)}&e=${encodeURIComponent(ev.slug)}`;
  await queueEmail(email, "login_link", { event: ev.name, link, minutes: String(minutes) });
}

/** Doğrulama bağlantısı tüketilir; kullanıcı yoksa parolasız başvuru sahibi hesabı açılır. */
export async function consumeApplicantLink(token: string) {
  const t = await consumeToken("EMAIL_LOGIN", token);
  const user = await db.user.upsert({
    where: { email: t.email },
    create: { email: t.email, name: t.email.split("@")[0]!, emailVerifiedAt: new Date() },
    update: { emailVerifiedAt: new Date() },
  });
  if (!user.isActive) throw new AppError("FORBIDDEN", "Hesabınız pasif durumda.");
  return user;
}

export async function activateAccount(token: string, password: string) {
  const pw = passwordSchema.parse(password);
  const t = await consumeToken("ACTIVATION", token);
  if (!t.userId) throw rule("Bağlantı geçersiz.");
  const user = await db.user.update({
    where: { id: t.userId },
    data: { passwordHash: await hashPassword(pw), mustChangePassword: false, emailVerifiedAt: new Date() },
  });
  await audit({ actorId: user.id, action: "auth.activated", entityType: "User", entityId: user.id });
  return user;
}

export async function changePassword(userId: string, current: string | null, next: string) {
  const pw = passwordSchema.parse(next);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.passwordHash) {
    if (!current || !(await verifyPassword(user.passwordHash, current))) throw new AppError("VALIDATION", "Mevcut şifre hatalı.", { current: ["Mevcut şifre hatalı"] });
    if (await verifyPassword(user.passwordHash, pw)) throw new AppError("VALIDATION", "Yeni şifre eskisiyle aynı olamaz.", { next: ["Farklı bir şifre seçin"] });
  }
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(pw), mustChangePassword: false } });
  await audit({ actorId: userId, action: "auth.password_changed", entityType: "User", entityId: userId });
}

export async function requestPasswordReset(emailRaw: string, ipHash: string) {
  const parsed = emailSchema.safeParse(emailRaw);
  if (!parsed.success) return; // kullanıcı keşfini önlemek için her zaman aynı yanıt
  const email = parsed.data;
  await rateLimit(`reset:ip:${ipHash}`, 10, 60 * 60);
  await rateLimit(`reset:email:${email}`, 3, 60 * 60);
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.isActive || !user.passwordHash) return;
  const { token, minutes } = await issueToken("PASSWORD_RESET", email, user.id);
  await queueEmail(email, "password_reset", { link: `${process.env.APP_URL}/sifre-sifirla?t=${encodeURIComponent(token)}`, minutes: String(minutes) });
}

export async function resetPassword(token: string, password: string) {
  const pw = passwordSchema.parse(password);
  const t = await consumeToken("PASSWORD_RESET", token);
  if (!t.userId) throw rule("Bağlantı geçersiz.");
  await db.user.update({ where: { id: t.userId }, data: { passwordHash: await hashPassword(pw), mustChangePassword: false, failedLogins: 0, lockedUntil: null } });
  // Tüm oturumlar iptal edilir
  await db.session.updateMany({ where: { userId: t.userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit({ actorId: t.userId, action: "auth.password_reset", entityType: "User", entityId: t.userId });
  return t.userId;
}
