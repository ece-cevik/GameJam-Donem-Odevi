"use server";
import { obj, prefixed, run, s } from "@/server/action";
import { getFileFromForm, saveUpload } from "@/server/storage";
import * as teams from "@/server/services/teams";
import * as games from "@/server/services/games";
import { db } from "@/server/db";
import { forbidden } from "@/server/errors";

export async function saveCreativeAction(_: unknown, fd: FormData) {
  return run((a) => teams.saveCreativeInput(a, s(fd, "eventId"), prefixed(fd, "ci.")), { msg: "Yaratıcı girdileriniz kaydedildi.", revalidate: "/panel" });
}
export async function previewTeamsAction(_: unknown, fd: FormData) {
  return run(async (a) => { await teams.previewTeams(a, s(fd, "eventId")); }, { msg: "Ön izleme oluşturuldu.", revalidate: "/panel" });
}
export async function commitTeamsAction(_: unknown, fd: FormData) {
  return run((a) => teams.commitTeams(a, s(fd, "eventId"), s(fd, "generationId"), s(fd, "reason") || undefined), { msg: "Takımlar oluşturuldu.", revalidate: "/panel" });
}
export async function moveMemberAction(_: unknown, fd: FormData) {
  return run((a) => teams.moveMember(a, s(fd, "eventId"), s(fd, "userId"), s(fd, "toTeamId"), s(fd, "reason")), { msg: "Üye taşındı.", revalidate: "/panel" });
}
export async function removeParticipantAction(_: unknown, fd: FormData) {
  return run((a) => teams.removeParticipant(a, s(fd, "eventId"), s(fd, "userId"), s(fd, "reason")), { msg: "Katılımcı ayrıldı; yetkileri kaldırıldı.", revalidate: "/panel" });
}
export async function addToTeamAction(_: unknown, fd: FormData) {
  return run((a) => teams.addToTeam(a, s(fd, "eventId"), s(fd, "userId"), s(fd, "teamId"), s(fd, "reason")), { msg: "Üye eklendi.", revalidate: "/panel" });
}
export async function teamProfileAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const team = await db.team.findUnique({ where: { id: s(fd, "teamId") } });
    const logo = getFileFromForm(fd, "logo");
    const saved = logo && team ? await saveUpload(logo, { purpose: "TEAM_LOGO", ownerId: a.id, eventId: team.eventId }) : null;
    await teams.updateTeamProfile(a, s(fd, "teamId"), { name: s(fd, "name"), bio: s(fd, "bio"), githubRepo: s(fd, "githubRepo") }, saved?.id);
  }, { msg: "Takım profili güncellendi.", revalidate: "/panel" });
}
export async function addTaskAction(_: unknown, fd: FormData) {
  return run((a) => teams.addTask(a, s(fd, "teamId"), s(fd, "title"), s(fd, "assigneeId") || undefined), { msg: "Görev eklendi.", revalidate: "/panel" });
}
export async function taskStatusAction(_: unknown, fd: FormData) {
  return run((a) => teams.setTaskStatus(a, s(fd, "taskId"), s(fd, "status") as "TODO"), { revalidate: "/panel" });
}
export async function devlogAction(_: unknown, fd: FormData) {
  return run((a) => teams.addDevlog(a, s(fd, "teamId"), s(fd, "title"), s(fd, "body")), { msg: "Devlog yayınlandı.", revalidate: "/panel" });
}
export async function supportAction(_: unknown, fd: FormData) {
  return run((a) => teams.createSupport(a, s(fd, "teamId"), s(fd, "title"), s(fd, "body")), { msg: "Destek talebi oluşturuldu.", revalidate: "/panel" });
}
export async function updateSupportAction(_: unknown, fd: FormData) {
  return run((a) => teams.updateSupport(a, s(fd, "supportId"), s(fd, "status") as "OPEN", s(fd, "response")), { msg: "Talep güncellendi.", revalidate: "/panel" });
}

export async function submitGameAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const teamId = s(fd, "teamId");
    const { team, member } = await teams.requireTeamAccess(a, teamId);
    if (!member) throw forbidden("Yalnızca takım üyeleri teslim yapabilir.");
    const ev = await db.event.findUniqueOrThrow({ where: { id: team.eventId } });
    if (new Date() > ev.jamEnd) return games.submitGameVersion(a, teamId, {}, {}); // son tarih hatasını dosya yüklemeden önce ver
    const cover = getFileFromForm(fd, "cover");
    const build = getFileFromForm(fd, "build");
    const shots = fd.getAll("screenshots").filter((f): f is File => typeof f === "object" && (f as File).size > 0).slice(0, 6);
    const coverF = cover ? await saveUpload(cover, { purpose: "GAME_COVER", ownerId: a.id, eventId: team.eventId }) : null;
    const buildF = build ? await saveUpload(build, { purpose: "GAME_BUILD", ownerId: a.id, eventId: team.eventId, html5: s(fd, "html5") === "on" }) : null;
    const shotIds = [];
    for (const f of shots) shotIds.push((await saveUpload(f, { purpose: "GAME_SCREENSHOT", ownerId: a.id, eventId: team.eventId })).id);
    const memberRoles = prefixed(fd, "role.");
    await games.submitGameVersion(a, teamId, { ...obj(fd, ["title", "description", "genre", "engine", "technologies", "videoUrl", "sourceUrl", "downloadUrl", "instructions"]), memberRoles }, {
      coverFileId: coverF?.id, screenshotIds: shotIds, gameFileId: buildF?.id, html5Entry: buildF?.html5Entry ?? null,
    });
  }, { msg: "Yeni sürüm teslim edildi.", revalidate: "/panel" });
}
export async function finalizeAction(_: unknown, fd: FormData) {
  return run((a) => games.finalizeVersion(a, s(fd, "versionId")), { msg: "Jüri sürümü kesinleştirildi.", revalidate: "/panel" });
}
