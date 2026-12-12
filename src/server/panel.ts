import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { db } from "./db";
import { eventRoles, pageUser } from "./auth/authz";
import type { EventRoleType } from "@/generated/prisma/client";

/** Panel sayfaları için ortak yükleyici: oturum + etkinlik + kullanıcının o etkinlikteki rolleri */
export const loadPanel = cache(async (eid: string) => {
  const actor = await pageUser();
  if (!/^[a-z0-9]{10,40}$/.test(eid)) notFound();
  const event = await db.event.findUnique({ where: { id: eid }, include: { activeTheme: true } });
  if (!event) notFound();
  const roles = await eventRoles(actor.id, eid);
  const isOrg = actor.isSystemAdmin || roles.has("ORGANIZER");
  if (!isOrg && roles.size === 0) notFound();
  const has = (...r: EventRoleType[]) => isOrg || r.some((x) => roles.has(x));
  return { actor, event, roles, isOrg, has };
});

/** Rol yoksa 404 (sayfanın varlığını da gizler) */
export async function requirePanel(eid: string, ...allowed: EventRoleType[]) {
  const p = await loadPanel(eid);
  if (!p.isOrg && !allowed.some((r) => p.roles.has(r))) notFound();
  return p;
}
