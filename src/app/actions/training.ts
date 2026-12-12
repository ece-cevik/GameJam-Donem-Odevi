"use server";
import { n, obj, run, s } from "@/server/action";
import { getFileFromForm, saveUpload } from "@/server/storage";
import * as tr from "@/server/services/trainings";
import type { AttendanceStatus, StaffRole } from "@/generated/prisma/client";

export async function upsertTrainingAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const staff = [
      ...fd.getAll("instructors").map((v) => ({ userId: String(v), role: "INSTRUCTOR" as StaffRole })),
      ...fd.getAll("assistants").map((v) => ({ userId: String(v), role: "ASSISTANT" as StaffRole })),
    ].filter((x) => x.userId);
    await tr.upsertTraining(a, s(fd, "eventId"), obj(fd, ["title", "description", "location", "startsAt", "endsAt"]), staff, s(fd, "trainingId") || undefined);
  }, { msg: "Eğitim kaydedildi.", revalidate: "/panel" });
}

export async function addMaterialAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const t = await tr.canViewTraining(a, s(fd, "trainingId"));
    const file = getFileFromForm(fd, "file");
    const saved = file ? await saveUpload(file, { purpose: "MATERIAL", ownerId: a.id, eventId: t?.eventId }) : null;
    await tr.addMaterial(a, s(fd, "trainingId"), { title: s(fd, "title"), type: s(fd, "type"), url: s(fd, "url") }, saved?.id);
  }, { msg: "Materyal paylaşıldı.", revalidate: "/panel" });
}

export async function askQuestionAction(_: unknown, fd: FormData) {
  return run((a) => tr.askQuestion(a, s(fd, "trainingId"), s(fd, "body")), { msg: "Sorunuz iletildi.", revalidate: "/panel" });
}
export async function answerQuestionAction(_: unknown, fd: FormData) {
  return run((a) => tr.answerQuestion(a, s(fd, "questionId"), s(fd, "answer")), { msg: "Yanıt kaydedildi.", revalidate: "/panel" });
}
export async function feedbackAction(_: unknown, fd: FormData) {
  return run((a) => tr.giveFeedback(a, s(fd, "trainingId"), n(fd, "rating"), s(fd, "comment")), { msg: "Değerlendirmeniz için teşekkürler.", revalidate: "/panel" });
}
export async function checkInAction(_: unknown, fd: FormData) {
  return run(async (a) => {
    const r = await tr.checkInWithQr(a, s(fd, "t"));
    return `Yoklamanız alındı: ${r.training} (${r.status === "LATE" ? "geç katılım" : "zamanında"})`;
  }, { revalidate: "/panel" });
}
export async function setAttendanceAction(_: unknown, fd: FormData) {
  return run((a) => tr.setAttendance(a, s(fd, "trainingId"), s(fd, "userId"), s(fd, "status") as AttendanceStatus, s(fd, "reason")), { msg: "Yoklama güncellendi.", revalidate: "/panel" });
}
export async function approveDurationAction(_: unknown, fd: FormData) {
  return run((a) => tr.approveActualDuration(a, s(fd, "trainingId"), n(fd, "minutes")), { msg: "Gerçekleşen süre onaylandı, hakedişler oluşturuldu.", revalidate: "/panel" });
}
export async function setFeeRateAction(_: unknown, fd: FormData) {
  return run((a) => tr.setFeeRate(a, s(fd, "eventId"), { role: s(fd, "role") as StaffRole, hourlyRate: n(fd, "hourlyRate"), userId: s(fd, "userId") || null, trainingId: s(fd, "trainingId") || null }), { msg: "Tarife kaydedildi.", revalidate: "/panel" });
}
export async function adjustPayoutAction(_: unknown, fd: FormData) {
  return run((a) => tr.adjustPayout(a, s(fd, "payoutId"), n(fd, "minutes"), s(fd, "reason")), { msg: "Hakediş düzeltildi ve kayıt altına alındı.", revalidate: "/panel" });
}
export async function payoutStatusAction(_: unknown, fd: FormData) {
  return run((a) => tr.setPayoutStatus(a, s(fd, "payoutId"), s(fd, "status") as "APPROVED" | "PAID", s(fd, "note"), s(fd, "paidAt") ? new Date(s(fd, "paidAt")) : undefined), { msg: "Durum güncellendi.", revalidate: "/panel" });
}
