"use server";
import { redirect } from "next/navigation";
import { b, run, s } from "@/server/action";
import { toActionError, type ActionResult } from "@/server/errors";
import { clientIp, createSession, destroySession, getActor, revokeAllSessions } from "@/server/auth/session";
import { hashIp } from "@/server/crypto";
import * as auth from "@/server/services/auth";
import { db } from "@/server/db";
import { z } from "zod";
import { assertNotDemo, DEMO_ACCOUNTS, isDemoMode, type DemoKey } from "@/server/demo";
import { rateLimit } from "@/server/rate-limit";

const safeNext = (v: string) => (/^\/(?!\/)[\w\-/?=&%.]*$/.test(v) ? v : "/panel"); // açık yönlendirme (open redirect) önlemi

export async function loginAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let ok = false;
  try {
    const user = await auth.login(s(fd, "email"), s(fd, "password"), hashIp(await clientIp()));
    await createSession(user.id);
    ok = true;
  } catch (e) {
    return toActionError(e);
  }
  if (ok) redirect(safeNext(s(fd, "next")));
  return { ok: true };
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

export async function requestApplicantLinkAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await auth.requestApplicantLink(s(fd, "email"), s(fd, "eventId"), hashIp(await clientIp()));
    return "Doğrulama bağlantısı üniversite e-postanıza gönderildi. Gelen kutunuzu (ve gereksiz klasörünü) kontrol edin.";
  }, { auth: false });
}

/** E-posta bağlantıları GET ile değil, sayfadaki butonla POST edilerek tüketilir (bağlantı tarayıcı botları token'ı yakmasın) */
export async function consumeApplicantLinkAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let slug = "";
  try {
    const user = await auth.consumeApplicantLink(s(fd, "t"));
    await createSession(user.id);
    slug = z.string().regex(/^[a-z0-9-]{3,60}$/).catch("").parse(s(fd, "e"));
  } catch (e) {
    return toActionError(e);
  }
  redirect(slug ? `/basvuru/${slug}` : "/panel");
}

export async function activateAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    if (s(fd, "password") !== s(fd, "password2")) return { ok: false, error: "Şifreler eşleşmiyor.", fieldErrors: { password2: ["Şifreler eşleşmiyor"] } };
    const user = await auth.activateAccount(s(fd, "t"), s(fd, "password"));
    await revokeAllSessions(user.id);
    await createSession(user.id);
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]!.message, fieldErrors: { password: e.issues.map((i) => i.message) } };
    return toActionError(e);
  }
  redirect("/panel");
}

export async function changePasswordAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    const actor = await getActor();
    if (!actor) return { ok: false, error: "Oturum açmanız gerekiyor." };
    assertNotDemo(actor);
    if (s(fd, "next") !== s(fd, "next2")) return { ok: false, error: "Şifreler eşleşmiyor.", fieldErrors: { next2: ["Şifreler eşleşmiyor"] } };
    await auth.changePassword(actor.id, s(fd, "current") || null, s(fd, "next"));
    // Şifre değişince diğer tüm oturumlar iptal edilir
    await revokeAllSessions(actor.id, actor.sessionId);
    return { ok: true, message: "Şifreniz güncellendi. Diğer cihazlardaki oturumlar kapatıldı." };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]!.message, fieldErrors: { next: e.issues.map((i) => i.message) } };
    return toActionError(e);
  }
}

export async function requestResetAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    await auth.requestPasswordReset(s(fd, "email"), hashIp(await clientIp()));
  } catch (e) {
    return toActionError(e);
  }
  return { ok: true, message: "Bu e-posta ile kayıtlı bir hesap varsa sıfırlama bağlantısı gönderildi." };
}

export async function resetAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    if (s(fd, "password") !== s(fd, "password2")) return { ok: false, error: "Şifreler eşleşmiyor." };
    await auth.resetPassword(s(fd, "t"), s(fd, "password"));
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]!.message };
    return toActionError(e);
  }
  redirect("/giris?sifirlandi=1");
}

export async function updateProfileAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async (a) => {
    const d = z.object({ name: z.string().trim().min(2).max(100), bio: z.string().trim().max(500).optional() }).parse({ name: s(fd, "name"), bio: s(fd, "bio") || undefined });
    await db.user.update({ where: { id: a.id }, data: { name: d.name, bio: d.bio ?? null } });
  }, { msg: "Profil güncellendi.", revalidate: "/hesap" });
}

export async function revokeSessionAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async (a) => {
    if (b(fd, "all")) return void (await revokeAllSessions(a.id, a.sessionId));
    // Yalnızca kendi oturumunu iptal edebilir (IDOR önlemi)
    await db.session.updateMany({ where: { id: s(fd, "id"), userId: a.id }, data: { revokedAt: new Date() } });
  }, { msg: "Oturum kapatıldı.", revalidate: "/hesap" });
}

/** Demo modu: önceden tanımlı sentetik hesapla şifresiz giriş (yalnızca DEMO_MODE=1 iken; hesaplar salt okunur) */
export async function demoLoginAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let target = "/panel";
  try {
    if (!isDemoMode()) return { ok: false, error: "Demo girişi bu sitede kapalı." };
    const key = s(fd, "rol");
    if (!Object.hasOwn(DEMO_ACCOUNTS, key)) return { ok: false, error: "Geçersiz demo hesabı." };
    await rateLimit(`demo:ip:${hashIp(await clientIp())}`, 30, 15 * 60);
    const user = await db.user.findUnique({ where: { email: DEMO_ACCOUNTS[key as DemoKey].email } });
    if (!user || !user.isActive) return { ok: false, error: "Demo hesabı bulunamadı." };
    await createSession(user.id);
    if (user.isSystemAdmin && key === "admin") target = "/admin";
  } catch (e) {
    return toActionError(e);
  }
  redirect(target);
}
