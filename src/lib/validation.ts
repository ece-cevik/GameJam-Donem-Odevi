import { z } from "zod";

/** İstemci ve sunucuda ortak kullanılan doğrulama şemaları. Sunucu her zaman yeniden doğrular. */
export const emailSchema = z.string().trim().toLowerCase().email("Geçerli bir e-posta girin").max(254);

export const passwordSchema = z
  .string()
  .min(10, "Şifre en az 10 karakter olmalı")
  .max(128, "Şifre en fazla 128 karakter olabilir")
  .refine((p) => /[a-zA-ZğüşöçıİĞÜŞÖÇ]/.test(p) && /\d/.test(p), "Şifre en az bir harf ve bir rakam içermeli");

export const phoneSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s()-]/g, ""))
  .pipe(z.string().regex(/^(\+90|0)?5\d{9}$/, "Geçerli bir cep telefonu girin (05xx xxx xx xx)"));

export const studentNoSchema = z.string().trim().regex(/^\d{9,12}$/, "Öğrenci numarası 9-12 haneli olmalı");

const httpUrl = z
  .string()
  .trim()
  .max(300)
  .url("Geçerli bir bağlantı girin")
  .refine((u) => /^https:\/\//i.test(u), "Bağlantı https:// ile başlamalı");
export const optionalUrl = z.preprocess((v) => (v === "" || v == null ? undefined : v), httpUrl.optional());
export const githubUsername = z.preprocess(
  (v) => (v === "" || v == null ? undefined : String(v).trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\/$/, "")),
  z.string().regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/, "Geçerli bir GitHub kullanıcı adı girin").optional(),
);
export const optionalText = (max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().max(max).optional());

export const applicationSchema = z.object({
  fullName: z.string().trim().min(3, "Ad-soyad gerekli").max(100),
  studentNo: studentNoSchema,
  phone: phoneSchema,
  departmentId: z.string().min(1, "Bölüm seçin").max(40),
  classYear: z.coerce.number().int().min(1, "Sınıf seçin").max(6),
  gpa: z.coerce.number().min(0, "0.00 - 4.00 arası").max(4, "0.00 - 4.00 arası"),
  category: z.enum(["PROGRAMMER", "DESIGNER"], { message: "Kategori seçin" }),
  github: githubUsername,
  portfolio: optionalUrl,
  experience: optionalText(2000),
  tools: optionalText(500),
  motivation: optionalText(2000),
});
export type ApplicationInput = z.infer<typeof applicationSchema>;

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Renk #RRGGBB biçiminde olmalı");
export const cuid = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

export function fieldErrors(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const i of err.issues) {
    const k = i.path.join(".") || "_";
    (out[k] ??= []).push(i.message);
  }
  return out;
}
