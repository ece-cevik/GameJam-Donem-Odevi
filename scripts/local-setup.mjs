// Demo/yerel kurulum: veritabanı boşsa demo verisini yükler.
// DEMO_MODE=1 ve DEMO_RESET=1 ise her açılışta demo verisini sıfırdan kurar (yüklenen dosyaları
// silen ücretsiz barındırmalarda veri ile dosyalar tutarlı kalsın diye). Gerçek etkinlikte KULLANMAYIN.
import pg from "pg";
import { execSync } from "node:child_process";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL?.split("?")[0] });
await c.connect();
if (process.env.DEMO_MODE === "1" && process.env.DEMO_RESET === "1") {
  const { rows } = await c.query(`select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`);
  if (rows.length) await c.query(`TRUNCATE ${rows.map((r) => `"${r.tablename.replace(/"/g, '""')}"`).join(", ")} RESTART IDENTITY CASCADE`);
  console.log("Demo verisi sıfırlanıyor…");
}
const { rows } = await c.query('select count(*)::int as n from "User"');
await c.end();
if (rows[0].n > 0) console.log("Veritabanında veri var, demo verisi atlandı.");
else execSync("npm run db:seed", { stdio: "inherit" });
