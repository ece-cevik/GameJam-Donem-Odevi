"use server";
import { b, n, prefixed, run, s } from "@/server/action";
import * as games from "@/server/services/games";
import * as events from "@/server/services/events";
import { clientIp } from "@/server/auth/session";
import { hashIp } from "@/server/crypto";
import { db } from "@/server/db";
import { requireOrganizer } from "@/server/auth/authz";
import { z } from "zod";

export async function voteAction(_: unknown, fd: FormData) {
  return run(async (a) => games.castVote(a, s(fd, "gameId"), hashIp(await clientIp())), { msg: "Oyunuz kaydedildi. Teşekkürler!", revalidate: "/oyunlar" });
}
export async function setJamThemeAction(_: unknown, fd: FormData) {
  return run((a) => events.setJamTheme(a, s(fd, "eventId"), s(fd, "theme")), { msg: "Tema kaydedildi; açıklanma zamanına kadar gizli kalacak.", revalidate: "/panel" });
}
export async function extendJamAction(_: unknown, fd: FormData) {
  return run((a) => events.extendJam(a, s(fd, "eventId"), n(fd, "minutes")), { msg: "Süre uzatıldı.", revalidate: "/panel" });
}
export async function publishGameAction(_: unknown, fd: FormData) {
  return run((a) => games.publishGame(a, s(fd, "gameId"), b(fd, "publish")), { msg: "Güncellendi.", revalidate: "/panel" });
}
export async function evaluationAction(_: unknown, fd: FormData) {
  const submit = s(fd, "intent") === "submit";
  return run((a) => games.saveEvaluation(a, s(fd, "gameId"), prefixed(fd, "c."), s(fd, "feedback"), submit), { msg: submit ? "Değerlendirme onaylandı ve kilitlendi." : "Taslak kaydedildi.", revalidate: "/panel" });
}

const rows = (fd: FormData) => {
  const names = fd.getAll("name").map(String);
  return names
    .map((name, i) => ({ name, weight: Number(fd.getAll("weight")[i]), minScore: Number(fd.getAll("minScore")[i] ?? 0), maxScore: Number(fd.getAll("maxScore")[i]) }))
    .filter((r) => r.name.trim());
};
export async function juryCriteriaAction(_: unknown, fd: FormData) {
  return run((a) => games.setJuryCriteria(a, s(fd, "eventId"), rows(fd)), { msg: "Jüri kriterleri kaydedildi.", revalidate: "/panel" });
}
export async function selectionCriteriaAction(_: unknown, fd: FormData) {
  return run((a) => games.setSelectionCriteria(a, s(fd, "eventId"), rows(fd).map(({ name, weight, maxScore }) => ({ name, weight, maxScore }))), { msg: "Seçim kriterleri kaydedildi.", revalidate: "/panel" });
}
export async function publishAwardsAction(_: unknown, fd: FormData) {
  return run((a) => games.publishAwards(a, s(fd, "eventId")), { msg: "Ödüller hesaplandı. Sonuçlar planlanan zamanda herkese açılacak.", revalidate: "/panel" });
}
export async function awardCategoryAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const eventId = s(fd, "eventId");
    await requireOrganizer(a, eventId);
    const d = z.object({ name: z.string().trim().min(2).max(80), kind: z.enum(["JURY_RANK", "PUBLIC_FAVORITE", "SPECIAL"]), prize: z.string().trim().max(200).optional() }).parse({ name: s(fd, "name"), kind: s(fd, "kind"), prize: s(fd, "prize") || undefined });
    await db.awardCategory.create({ data: { ...d, eventId } });
  }, { msg: "Ödül kategorisi eklendi.", revalidate: "/panel" });
}
export async function specialAwardAction(_: unknown, fd: FormData) {
  return run((a) => games.setSpecialAward(a, s(fd, "categoryId"), s(fd, "gameId")), { msg: "Özel ödül atandı.", revalidate: "/panel" });
}
