/**
 * Arka plan işçisi (ayrı süreç): uzun/zamanlanmış işler web isteklerini bloklamaz.
 *  - E-posta kuyruğu (yeniden deneme ile)
 *  - Süresi dolan davetler → sıradaki yedeğe davet
 *  - Planlanmış duyurular
 *  - Son tarih sonrası jüri sürümü otomatik kesinleştirme
 *  - Hatırlatmalar (saatlik)
 * Çalıştırma: npm run worker
 */
import "dotenv/config";
import { runJobs } from "@/server/jobs";

let lastReminder = 0;
let stopping = false;
async function tick() {
  const reminders = Date.now() - lastReminder > 3600_000;
  if (reminders) lastReminder = Date.now();
  await runJobs({ reminders });
}
async function main() {
  console.log("[worker] başladı");
  const once = process.argv.includes("--once");
  do {
    await tick();
    if (!once) await new Promise((r) => setTimeout(r, 15_000));
  } while (!once && !stopping);
  process.exit(0);
}
process.on("SIGTERM", () => (stopping = true));
process.on("SIGINT", () => (stopping = true));
main();
