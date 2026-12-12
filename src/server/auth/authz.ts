import "server-only";
import { redirect } from "next/navigation";
import { db } from "../db";
import { AppError, forbidden } from "../errors";
import { getActor, type Actor } from "./session";
import type { EventRoleType } from "@/generated/prisma/client";

/** Sunucu tarafı yetkilendirme: her işlem rol + etkinlik + kaynak sahipliğine göre kontrol edilir. */
export type Principal = Pick<Actor, "id" | "isSystemAdmin"> & Partial<Actor>;

export async function requireUser(): Promise<Actor> {
  const a = await getActor();
  if (!a) throw new AppError("UNAUTHENTICATED", "Oturum açmanız gerekiyor.");
  return a;
}

/** Sayfalar için: oturum yoksa girişe yönlendir, geçici şifre varsa değiştirmeye zorla */
export async function pageUser(opts: { allowPasswordChange?: boolean } = {}): Promise<Actor> {
  const a = await getActor();
  if (!a) redirect("/giris");
  if (a.mustChangePassword && !opts.allowPasswordChange) redirect("/hesap/sifre?zorunlu=1");
  return a;
}

export async function eventRoles(userId: string, eventId: string): Promise<Set<EventRoleType>> {
  const rows = await db.eventRole.findMany({ where: { userId, eventId, revokedAt: null }, select: { role: true } });
  return new Set(rows.map((r) => r.role));
}

/** Sistem yöneticisi tüm etkinliklerde organizatör yetkisine sahiptir. */
export async function hasEventRole(p: Principal, eventId: string, roles: EventRoleType[]) {
  if (p.isSystemAdmin) return true;
  const mine = await eventRoles(p.id, eventId);
  return roles.some((r) => mine.has(r));
}

export async function requireEventRole(p: Principal, eventId: string, roles: EventRoleType[]) {
  if (!(await hasEventRole(p, eventId, roles))) throw forbidden();
}

export const requireOrganizer = (p: Principal, eventId: string) => requireEventRole(p, eventId, ["ORGANIZER"]);

export function requireAdmin(p: Principal) {
  if (!p.isSystemAdmin) throw forbidden();
}
