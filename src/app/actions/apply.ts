"use server";
import { b, obj, prefixed, run, s } from "@/server/action";
import { getFileFromForm } from "@/server/storage";
import * as apps from "@/server/services/applications";
import { requireUser } from "@/server/auth/authz";
import { toActionError, type ActionResult } from "@/server/errors";
import { revalidatePath } from "next/cache";
import { assertNotDemo } from "@/server/demo";

const FIELDS = ["fullName", "studentNo", "phone", "departmentId", "classYear", "gpa", "category", "github", "portfolio", "experience", "tools", "motivation"];

export async function submitApplicationAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    // Başvuru sahibi parolasız hesapla gelir; mustChangePassword kontrolü gerekmez
    const a = await requireUser();
    assertNotDemo(a);
    const existed = s(fd, "existing") === "1";
    await apps.submitApplication(a.id, s(fd, "eventId"), obj(fd, FIELDS), getFileFromForm(fd, "transcript"), prefixed(fd, "extra."));
    revalidatePath("/basvuru", "layout");
    return { ok: true, message: existed ? "Başvurunuz güncellendi." : "Başvurunuz alındı! Onay e-postası gönderildi." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function respondInviteAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run((a) => apps.respondInvite(a.id, s(fd, "applicationId"), b(fd, "accept")), { msg: "Yanıtınız kaydedildi.", revalidate: "/basvuru" });
}

export async function withdrawAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run((a) => apps.withdrawApplication(a.id, s(fd, "applicationId")), { msg: "Başvurunuz geri çekildi.", revalidate: "/basvuru" });
}
