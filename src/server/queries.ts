import "server-only";
import { db } from "./db";

/** Herkese açık etkinlik verisi: yalnızca yayımlanmaya uygun alanlar seçilir (kişisel veri yok). */
export async function publicEvent(slug: string) {
  const ev = await db.event.findUnique({
    where: { slug },
    select: {
      id: true, slug: true, name: true, year: true, description: true, location: true, contactEmail: true, contactPhone: true, rules: true, status: true,
      applicationStart: true, applicationEnd: true, trainingStart: true, trainingEnd: true, creativeDeadline: true, jamStart: true, jamEnd: true,
      themeRevealAt: true, resultsAt: true, votingEnd: true, programmerQuota: true, designerQuota: true, config: true, faq: true,
      activeTheme: true,
    },
  });
  if (!ev || ev.status === "DRAFT") return null;
  return ev;
}

export async function eventPeople(eventId: string) {
  const roles = await db.eventRole.findMany({
    where: { eventId, revokedAt: null, role: { in: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY"] } },
    select: { role: true, user: { select: { id: true, name: true, bio: true } } },
  });
  return roles;
}

export const fileUrl = (id: string | null | undefined) => (id ? `/dosya/${id}` : null);
