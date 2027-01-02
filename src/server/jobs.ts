import "server-only";
import { processOutbox } from "./mail/outbox";
import { expireInvitesAndPromote } from "./services/applications";
import { dispatchDueAnnouncements, sendReminders } from "./services/comms";
import { autoFinalize } from "./services/games";

/** Zamanlanmış işler: hem sürekli çalışan worker hem de Vercel Cron tarafından kullanılır. */
export async function runJobs(opts: { reminders: boolean }) {
  const jobs: [string, () => Promise<unknown>][] = [
    ["outbox", () => processOutbox()],
    ["invites", () => expireInvitesAndPromote()],
    ["announcements", () => dispatchDueAnnouncements()],
    ["finalize", () => autoFinalize()],
  ];
  if (opts.reminders) jobs.push(["reminders", () => sendReminders()]);
  const results: Record<string, string> = {};
  for (const [name, fn] of jobs) {
    try {
      const r = await fn();
      results[name] = "ok";
      if (r && (typeof r === "number" ? r > 0 : (r as { claimed?: number }).claimed)) console.log(`[jobs] ${name}:`, JSON.stringify(r));
    } catch (e) {
      // Bir işin hatası diğerlerini durdurmaz (harici servis kesintisi yönetimi)
      results[name] = "error";
      console.error(`[jobs] ${name} hata:`, e instanceof Error ? e.message : e);
    }
  }
  return results;
}
