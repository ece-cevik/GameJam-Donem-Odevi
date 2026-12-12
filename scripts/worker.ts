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
import { processOutbox } from "@/server/mail/outbox";
import { expireInvitesAndPromote } from "@/server/services/applications";
import { dispatchDueAnnouncements, sendReminders } from "@/server/services/comms";
import { autoFinalize } from "@/server/services/games";

let lastReminder = 0;
let stopping = false;
async function tick() {
  const jobs: [string, () => Promise<unknown>][] = [
    ["outbox", () => processOutbox()],
    ["invites", () => expireInvitesAndPromote()],
    ["announcements", () => dispatchDueAnnouncements()],
    ["finalize", () => autoFinalize()],
  ];
  if (Date.now() - lastReminder > 3600_000) {
    jobs.push(["reminders", () => sendReminders()]);
    lastReminder = Date.now();
  }
  for (const [name, fn] of jobs) {
    try {
      const r = await fn();
      if (r && (typeof r === "number" ? r > 0 : (r as { claimed?: number }).claimed)) console.log(`[worker] ${name}:`, JSON.stringify(r));
    } catch (e) {
      // Bir işin hatası diğerlerini durdurmaz (harici servis kesintisi yönetimi)
      console.error(`[worker] ${name} hata:`, e instanceof Error ? e.message : e);
    }
  }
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
