import "server-only";
import { putObject } from "../object-store";
import nodemailer from "nodemailer";
import { after } from "next/server";
import { db, type Tx } from "../db";
import { renderTemplate } from "./templates";

/**
 * Giden kutusu (outbox) deseni: e-postalar iş işlemiyle aynı transaction içinde kuyruğa
 * yazılır, ayrı bir worker süreci gönderir. Böylece SMTP kesintisi kabul kaydını bozmaz,
 * istekler uzun işlemlerle bloklanmaz ve başarısız gönderimler yeniden denenir.
 */
export async function queueEmail(
  to: string,
  template: string,
  vars: Record<string, string>,
  related?: { type: string; id: string },
  tx: Tx | typeof db = db,
) {
  const { subject, text, html } = await renderTemplate(template, vars);
  const rec = await tx.emailOutbox.create({
    data: { to, subject, text, html, relatedType: related?.type, relatedId: related?.id },
  });
  scheduleOutboxAfterResponse();
  return rec;
}

/**
 * Sunucusuz ortamda (Vercel) sürekli çalışan worker yoktur: kuyruğa e-posta eklendiğinde
 * yanıt gönderildikten sonra kuyruk işlenir. Worker/cron bağlamında (istek yoksa) sessizce atlanır.
 */
function scheduleOutboxAfterResponse() {
  if (!process.env.VERCEL) return;
  try {
    after(() => processOutbox().catch((e) => console.error("[outbox] hata:", e instanceof Error ? e.message : e)));
  } catch {
    /* istek bağlamı dışında */
  }
}

const MAX_ATTEMPTS = 6;

type Sender = (msg: { to: string; subject: string; text: string; html: string }) => Promise<void>;

function defaultSender(): Sender {
  const url = process.env.SMTP_URL;
  if (url) {
    const t = nodemailer.createTransport(url);
    return async (m) => {
      await t.sendMail({ from: process.env.MAIL_FROM, ...m });
    };
  }
  // Üretimde sessizce dosyaya yazmak e-postaların kaybolmasına yol açar: hata ver, kayıtlar kuyrukta beklesin
  if (process.env.NODE_ENV === "production" && process.env.MAIL_DEV_FILES !== "1") {
    return async () => {
      throw new Error("SMTP_URL tanımlı değil");
    };
  }
  // Geliştirme / yerel deneme (MAIL_DEV_FILES=1): gerçek gönderim yerine dosyaya yaz (storage/mail-dev)
  return async (m) => {
    await putObject(`mail-dev/${Date.now()}-${Math.random().toString(36).slice(2)}.json`, JSON.stringify(m, null, 2), "application/json");
  };
}

/** Kuyruktan iş alır; FOR UPDATE SKIP LOCKED ile birden fazla worker güvenle çalışabilir. */
export async function processOutbox(batch = 20, send: Sender = defaultSender()) {
  const claimed = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "EmailOutbox" WHERE status = 'PENDING' AND "nextAttemptAt" <= now()
      ORDER BY "createdAt" LIMIT ${batch} FOR UPDATE SKIP LOCKED`;
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    // Kilit süresince başka worker almasın diye ileri tarih at
    await tx.emailOutbox.updateMany({ where: { id: { in: ids } }, data: { nextAttemptAt: new Date(Date.now() + 5 * 60_000) } });
    return tx.emailOutbox.findMany({ where: { id: { in: ids } } });
  });
  let sent = 0;
  for (const m of claimed) {
    try {
      await send({ to: m.to, subject: m.subject, text: m.text, html: m.html });
      await db.emailOutbox.update({ where: { id: m.id }, data: { status: "SENT", sentAt: new Date(), attempts: { increment: 1 }, lastError: null } });
      sent++;
    } catch (e) {
      const attempts = m.attempts + 1;
      await db.emailOutbox.update({
        where: { id: m.id },
        data: {
          attempts,
          lastError: (e instanceof Error ? e.message : "send failed").slice(0, 300),
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          nextAttemptAt: new Date(Date.now() + Math.min(2 ** attempts, 60) * 60_000),
        },
      });
    }
  }
  return { claimed: claimed.length, sent };
}

export async function retryEmail(id: string) {
  await db.emailOutbox.update({ where: { id }, data: { status: "PENDING", nextAttemptAt: new Date(), attempts: 0 } });
}
