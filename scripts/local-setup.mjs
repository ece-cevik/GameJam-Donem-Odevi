// Yerel Docker denemesi: veritabanı boşsa demo verisini yükler (yalnızca docker-compose.local.yml kullanır).
import pg from "pg";
import { execSync } from "node:child_process";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const { rows } = await c.query('select count(*)::int as n from "User"');
await c.end();
if (rows[0].n > 0) console.log("Veritabanında veri var, demo verisi atlandı.");
else execSync("npm run db:seed", { stdio: "inherit" });
