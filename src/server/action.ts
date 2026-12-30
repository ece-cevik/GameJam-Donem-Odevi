import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { toActionError, type ActionResult } from "./errors";
import { fieldErrors } from "@/lib/validation";
import { fromLocalInput } from "@/lib/phase";
import { requireUser } from "./auth/authz";
import type { Actor } from "./auth/session";
import { assertNotDemo } from "./demo";

/** Sunucu eylemi sarmalayıcı: kimlik doğrulama + merkezi hata yönetimi + önbellek yenileme */
export async function run(fn: (actor: Actor) => Promise<unknown>, opts: { msg?: string; revalidate?: string | string[]; auth?: boolean } = {}): Promise<ActionResult> {
  try {
    const actor = opts.auth === false ? (null as unknown as Actor) : await requireUser();
    if (actor && actor.mustChangePassword) return { ok: false, error: "Devam etmeden önce şifrenizi değiştirmelisiniz." };
    assertNotDemo(actor); // demo hesaplar salt okunur
    const out = await fn(actor);
    for (const p of [opts.revalidate ?? []].flat()) revalidatePath(p, "layout");
    return { ok: true, message: typeof out === "string" ? out : opts.msg };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues.map((i) => i.message).join("; "), fieldErrors: fieldErrors(e) };
    return toActionError(e);
  }
}

const DATE_KEYS = /^(applicationStart|applicationEnd|trainingStart|trainingEnd|creativeDeadline|jamStart|jamEnd|themeRevealAt|resultsAt|votingEnd|startsAt|endsAt|publishAt|date|paidAt)$/;
export const s = (fd: FormData, k: string) => {
  const v = fd.get(k);
  const str = typeof v === "string" ? v : "";
  return DATE_KEYS.test(k) ? fromLocalInput(str) : str;
};
export const n = (fd: FormData, k: string) => Number(s(fd, k));
export const b = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
export const obj = (fd: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, s(fd, k)]));
export const prefixed = (fd: FormData, prefix: string) => {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (k.startsWith(prefix) && typeof v === "string") out[k.slice(prefix.length)] = v;
  return out;
};
