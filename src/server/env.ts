import "server-only";
import { z } from "zod";

/**
 * Ortam değişkenleri tek noktadan doğrulanır. Gizli anahtarlar yalnızca sunucu
 * tarafında okunur; NEXT_PUBLIC_ öneki kullanılmadığı için istemci paketine girmez.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  APP_URL: z.string().url(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET en az 32 karakter olmalı"),
  STORAGE_DIR: z.string().default("./storage"),
  SMTP_URL: z.string().optional().default(""),
  MAIL_FROM: z.string().default("Game Jam <no-reply@example.test>"),
  GITHUB_TOKEN: z.string().optional().default(""),
  TRUST_PROXY: z.enum(["0", "1"]).default("0"),
});

let cached: z.infer<typeof schema> | null = null;
export function env() {
  if (!cached) {
    const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
    const parsed = schema.safeParse({
      ...process.env,
      // Vercel: adres ve proxy ayarı platformdan gelir
      APP_URL: process.env.APP_URL || (vercelUrl ? `https://${vercelUrl}` : undefined),
      TRUST_PROXY: process.env.TRUST_PROXY || (process.env.VERCEL ? "1" : undefined),
    });
    if (!parsed.success) {
      // Değerleri değil yalnızca alan adlarını logla
      throw new Error("Geçersiz ortam değişkenleri: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
    }
    cached = parsed.data;
  }
  return cached;
}
