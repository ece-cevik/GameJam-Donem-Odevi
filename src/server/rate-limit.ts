import "server-only";
import { db } from "./db";
import { AppError } from "./errors";

/**
 * Veritabanı tabanlı sabit pencere hız sınırlayıcı. Birden fazla sunucu örneğinde
 * de tutarlı çalışır (tek atomik UPSERT).
 */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count") VALUES (${key}, now(), 1)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${windowSec}) THEN 1 ELSE "RateLimit"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${windowSec}) THEN now() ELSE "RateLimit"."windowStart" END
    RETURNING "count"`;
  if ((rows[0]?.count ?? 0) > limit) {
    throw new AppError("RATE_LIMITED", "Çok fazla deneme yaptınız. Lütfen biraz sonra tekrar deneyin.");
  }
}
