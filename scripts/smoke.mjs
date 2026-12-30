/**
 * Uçtan uca duman testi: seed verisiyle çalışan bir sunucuda 6 rolün ~40 sayfasını
 * gerçek tarayıcıda açar; HTTP hatası, konsol hatası (CSP ihlali dahil) veya JS hatası
 * varsa başarısız olur.
 *   BASE_URL=http://localhost:3000 [CHROME_PATH=/usr/bin/google-chrome] npm run test:smoke
 * Önce: npm run db:seed ve sunucuyu başlatın (npm run dev veya npm run build && npm start).
 */
import "dotenv/config";
import pg from "pg";
import { chromium } from "@playwright/test";

const B = process.env.BASE_URL ?? "http://localhost:3000";
const PASS = process.env.SEED_PASSWORD || "DemoSifre2026";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL?.split("?")[0] });
await client.connect();
const one = async (sql, args = []) => (await client.query(sql, args)).rows[0]?.id;
const jam = await one(`select id from "Event" where slug='game-jam-2026-guz'`);
const done = await one(`select id from "Event" where slug='game-jam-2026-bahar'`);
const app = await one(`select id from "Application" where "eventId"=$1 limit 1`, [jam]);
const training = await one(`select id from "Training" where "eventId"=$1 limit 1`, [jam]);
const game = (await client.query(`select slug from "Game" where "publishedAt" is not null limit 1`)).rows[0]?.slug;
await client.end();
if (!jam || !done) { console.error("Seed verisi bulunamadı: önce npm run db:seed"); process.exit(1); }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
const errors = [];
async function session(email, paths, tag) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[${tag}] ${page.url()} :: ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => errors.push(`[${tag}] PAGEERROR ${page.url()} :: ${e.message.slice(0, 200)}`));
  if (email) {
    await page.goto(B + "/giris");
    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", PASS);
    await Promise.all([page.waitForURL(/panel|admin/, { timeout: 30000 }), page.click("button[type=submit] >> text=Giriş yap")]);
  }
  for (const p of paths) {
    const r = await page.goto(B + p, { waitUntil: "networkidle", timeout: 60000 });
    if (r?.status() !== 200) errors.push(`[${tag}] ${p} -> ${r?.status()}`);
  }
  await ctx.close();
  console.log(`✓ ${tag}: ${paths.length} sayfa`);
}
const e = jam;
await session(null, ["/", "/etkinlik/game-jam-2026-guz", "/etkinlik/game-jam-2025", "/arsiv", "/basvuru/game-jam-2027", "/belge-dogrula", ...(game ? [`/oyunlar/${game}`] : [])], "ziyaretçi");
await session("organizator@demo.gamejam.test", ["/panel", `/panel/${e}`, `/panel/${e}/ayarlar`, `/panel/${e}/basvurular`, `/panel/${e}/basvurular/${app}`, `/panel/${e}/egitimler`, `/panel/${e}/egitimler/${training}`, `/panel/${e}/ucretler`, `/panel/${e}/yaratici`, `/panel/${e}/takimlar`, `/panel/${e}/jam`, `/panel/${e}/juri`, `/panel/${e}/sonuclar`, `/panel/${e}/duyurular`, `/panel/${e}/sertifikalar`, `/panel/${e}/medya`, `/panel/${e}/kaynaklar`, `/panel/${e}/raporlar`, `/panel/${e}/eposta`, `/panel/${e}/denetim`, `/panel/${done}/sonuclar`], "organizatör");
await session("katilimci@ogr.balikesir.edu.tr", ["/panel", `/panel/${e}`, `/panel/${e}/takim`, `/panel/${e}/egitimler`, `/panel/${e}/yaratici`, `/panel/${done}/sertifikalar`, "/hesap"], "katılımcı");
await session("egitmen@demo.gamejam.test", [`/panel/${e}`, `/panel/${e}/ucretler`, `/panel/${e}/destek`], "eğitmen");
await session("juri@demo.gamejam.test", [`/panel/${e}/juri`], "jüri");
await session("admin@demo.gamejam.test", ["/admin"], "admin");
await browser.close();
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("Duman testi başarılı: hata yok.");
