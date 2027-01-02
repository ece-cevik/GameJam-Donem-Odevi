// Vercel derleme adımı: Prisma istemcisi → migration → (demo ise) demo verisi → Next derlemesi.
// Vercel "vercel-build" betiğini otomatik çalıştırır. Ortam değişkenleri derleme sırasında da mevcuttur.
import { execSync } from "node:child_process";
const sh = (cmd, env = {}) => execSync(cmd, { stdio: "inherit", env: { ...process.env, ...env } });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL tanımlı değil: Vercel projesine bir Postgres (Neon) veritabanı bağlayın.");
  process.exit(1);
}
sh("npx prisma generate");
sh("npx prisma migrate deploy");
if (process.env.DEMO_SEED === "1") {
  if (!process.env.SEED_PASSWORD) {
    console.error("DEMO_SEED=1 iken SEED_PASSWORD zorunludur.");
    process.exit(1);
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) console.warn("Uyarı: BLOB_READ_WRITE_TOKEN yok, demo dosyaları kalıcı olmayacak.");
  sh("node scripts/local-setup.mjs", { ALLOW_PROD_SEED: "1" });
}
sh("npx next build");
