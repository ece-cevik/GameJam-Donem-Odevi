import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { db } from "../db";
import { hashIp, randomToken, sha256 } from "../crypto";

const SESSION_DAYS = 7;
const IDLE_HOURS = 24;
const isProd = process.env.NODE_ENV === "production";
// __Host- öneki: yalnızca Secure, Path=/ ve Domain'siz çerezlere izin verir (alt alan adı saldırılarını önler)
export const SESSION_COOKIE = isProd ? "__Host-gj_session" : "gj_session";

export type Actor = {
  id: string;
  email: string;
  name: string;
  isSystemAdmin: boolean;
  mustChangePassword: boolean;
  sessionId: string;
};

export async function clientIp() {
  const h = await headers();
  // Yalnızca güvenilir ters vekil arkasında X-Forwarded-For kullanılır
  if (process.env.TRUST_PROXY === "1") return h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return h.get("x-real-ip") || "local";
}

export async function createSession(userId: string) {
  const token = randomToken(32);
  const h = await headers();
  await db.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5),
      ipHash: hashIp(await clientIp()),
      userAgent: h.get("user-agent")?.slice(0, 200) ?? null,
    },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

/** İstek başına bir kez çözülür (React cache). Pasif hesap / iptal / süre aşımı → null */
export const getActor = cache(async (): Promise<Actor | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  const now = Date.now();
  if (
    !s ||
    s.revokedAt ||
    s.expiresAt.getTime() < now ||
    s.lastSeenAt.getTime() < now - IDLE_HOURS * 36e5 ||
    !s.user.isActive
  )
    return null;
  if (now - s.lastSeenAt.getTime() > 5 * 60_000) {
    await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } });
  }
  return {
    id: s.user.id,
    email: s.user.email,
    name: s.user.name,
    isSystemAdmin: s.user.isSystemAdmin,
    mustChangePassword: s.user.mustChangePassword,
    sessionId: s.id,
  };
});

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.updateMany({ where: { tokenHash: sha256(token) }, data: { revokedAt: new Date() } });
  jar.delete(SESSION_COOKIE);
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string) {
  await db.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    data: { revokedAt: new Date() },
  });
}
