/**
 * Merkezi hata yönetimi. İş kuralı hataları kullanıcıya güvenli mesajla döner;
 * beklenmeyen hatalar loglanır ama ayrıntıları (stack, SQL) istemciye sızdırılmaz.
 */
export class AppError extends Error {
  constructor(
    public code: "VALIDATION" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "RATE_LIMITED" | "RULE",
    message: string,
    public fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}
export const forbidden = (msg = "Bu işlem için yetkiniz yok.") => new AppError("FORBIDDEN", msg);
export const notFound = (msg = "Kayıt bulunamadı.") => new AppError("NOT_FOUND", msg);
export const rule = (msg: string) => new AppError("RULE", msg);
export const conflict = (msg: string) => new AppError("CONFLICT", msg);

export type ActionResult<T = unknown> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002";
}

export function toActionError(e: unknown): ActionResult<never> {
  if (e instanceof AppError) return { ok: false, error: e.message, fieldErrors: e.fieldErrors };
  if (isUniqueViolation(e)) return { ok: false, error: "Bu kayıt zaten mevcut (mükerrer kayıt engellendi)." };
  // Next.js yönlendirme/notFound sinyallerini yutmayalım
  if (typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
  const id = Math.random().toString(36).slice(2, 10);
  console.error(`[error:${id}]`, e instanceof Error ? e.message : "unknown error");
  return { ok: false, error: `Beklenmeyen bir hata oluştu. (Hata kodu: ${id})` };
}
