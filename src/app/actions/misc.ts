"use server";
import { b, run, s } from "@/server/action";
import { getFileFromForm, saveUpload } from "@/server/storage";
import * as comms from "@/server/services/comms";
import * as certs from "@/server/services/certificates";
import * as media from "@/server/services/media";
import * as res from "@/server/services/resources";
import type { CertificateType } from "@/generated/prisma/client";

export async function announcementAction(_: unknown, fd: FormData) {
  return run((a) => comms.createAnnouncement(a, s(fd, "eventId"), { title: s(fd, "title"), body: s(fd, "body"), audience: fd.getAll("audience").map(String), publishAt: s(fd, "publishAt") || undefined, sendEmail: b(fd, "sendEmail") }), { msg: "Duyuru oluşturuldu.", revalidate: "/panel" });
}
export async function readAnnouncementAction(_: unknown, fd: FormData) {
  return run((a) => comms.markAnnouncementRead(a, s(fd, "id")), { revalidate: "/panel" });
}
export async function readNotificationsAction() {
  return run((a) => comms.markNotificationsRead(a), { msg: "Tümü okundu.", revalidate: "/" });
}
export async function issueCertsAction(_: unknown, fd: FormData) {
  return run(async (a) => `${await certs.issueCertificates(a, s(fd, "eventId"))} yeni belge düzenlendi.`, { revalidate: "/panel" });
}
export async function revokeCertAction(_: unknown, fd: FormData) {
  return run((a) => certs.revokeCertificate(a, s(fd, "id"), s(fd, "reason")), { msg: "Belge iptal edildi.", revalidate: "/panel" });
}
export async function certTemplateAction(_: unknown, fd: FormData) {
  return run((a) => certs.saveTemplate(a, s(fd, "eventId"), s(fd, "type") as CertificateType, s(fd, "title"), s(fd, "body")), { msg: "Şablon kaydedildi.", revalidate: "/panel" });
}
export async function postMediaAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const eventId = s(fd, "eventId");
    const f = getFileFromForm(fd, "file");
    const saved = f ? await saveUpload(f, { purpose: "MEDIA", ownerId: a.id, eventId }) : null;
    await media.createPost(a, eventId, { caption: s(fd, "caption"), visibility: s(fd, "visibility"), albumId: s(fd, "albumId") || undefined, videoUrl: s(fd, "videoUrl"), tagUserIds: fd.getAll("tagUser").map(String), tagTeamIds: fd.getAll("tagTeam").map(String) }, saved?.id);
  }, { msg: "Paylaşıldı.", revalidate: "/panel" });
}
export async function likeAction(_: unknown, fd: FormData) {
  return run((a) => media.toggleLike(a, s(fd, "postId")), { revalidate: "/panel" });
}
export async function commentAction(_: unknown, fd: FormData) {
  return run((a) => media.addComment(a, s(fd, "postId"), s(fd, "body")), { revalidate: "/panel" });
}
export async function reportAction(_: unknown, fd: FormData) {
  return run((a) => media.reportPost(a, s(fd, "postId"), s(fd, "reason")), { msg: "Bildiriminiz alındı.", revalidate: "/panel" });
}
export async function moderateAction(_: unknown, fd: FormData) {
  return run((a) => media.moderatePost(a, s(fd, "postId"), s(fd, "status") as "VISIBLE" | "HIDDEN"), { msg: "Güncellendi.", revalidate: "/panel" });
}
export async function deletePostAction(_: unknown, fd: FormData) {
  return run((a) => media.deletePost(a, s(fd, "postId")), { msg: "Silindi.", revalidate: "/panel" });
}
export async function albumAction(_: unknown, fd: FormData) {
  return run((a) => media.createAlbum(a, s(fd, "eventId"), s(fd, "name")), { msg: "Albüm oluşturuldu.", revalidate: "/panel" });
}
export async function sponsorAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const eventId = s(fd, "eventId");
    const f = getFileFromForm(fd, "logo");
    const saved = f ? await saveUpload(f, { purpose: "SPONSOR_LOGO", ownerId: a.id, eventId }) : null;
    await res.addSponsor(a, eventId, Object.fromEntries(["name", "url", "tier", "cashAmount", "inKind"].map((k) => [k, s(fd, k)])), saved?.id);
  }, { msg: "Sponsor eklendi.", revalidate: "/" });
}
export async function budgetAction(_: unknown, fd: FormData) {
  return run((a) => res.addBudgetItem(a, s(fd, "eventId"), Object.fromEntries(["kind", "category", "amount", "description", "date"].map((k) => [k, s(fd, k)]))), { msg: "Kayıt eklendi.", revalidate: "/panel" });
}
export async function deleteBudgetAction(_: unknown, fd: FormData) {
  return run((a) => res.deleteBudgetItem(a, s(fd, "id")), { msg: "Silindi.", revalidate: "/panel" });
}
export async function equipmentAction(_: unknown, fd: FormData) {
  return run((a) => res.addEquipment(a, s(fd, "eventId"), Object.fromEntries(["name", "serial", "assignedTeamId", "workspace"].map((k) => [k, s(fd, k) || undefined]))), { msg: "Eklendi.", revalidate: "/panel" });
}
export async function mealAction(_: unknown, fd: FormData) {
  return run((a) => res.addMeal(a, s(fd, "eventId"), Object.fromEntries(["date", "meal", "headcount", "note"].map((k) => [k, s(fd, k) || undefined]))), { msg: "Eklendi.", revalidate: "/panel" });
}
export async function orgTaskAction(_: unknown, fd: FormData) {
  return run((a) => res.addOrgTask(a, s(fd, "eventId"), s(fd, "title"), s(fd, "assigneeId") || undefined), { msg: "Görev eklendi.", revalidate: "/panel" });
}
export async function orgTaskStatusAction(_: unknown, fd: FormData) {
  return run((a) => res.setOrgTaskStatus(a, s(fd, "id"), s(fd, "status") as "TODO"), { revalidate: "/panel" });
}
