import "server-only";
import { db } from "../db";

/** Varsayılan şablonlar; yönetim panelinden EmailTemplate tablosu üzerinden değiştirilebilir. */
export const DEFAULT_TEMPLATES: Record<string, { subject: string; body: string; vars: string[] }> = {
  login_link: {
    subject: "{{event}} başvurusu – e-posta doğrulama",
    body: "Merhaba,\n\nBaşvurunuza devam etmek için aşağıdaki bağlantıyı kullanın. Bağlantı {{minutes}} dakika geçerlidir ve yalnızca bir kez kullanılabilir.\n\n{{link}}\n\nBu isteği siz yapmadıysanız bu e-postayı yok sayabilirsiniz.",
    vars: ["event", "link", "minutes"],
  },
  application_received: {
    subject: "{{event}} başvurunuz alındı",
    body: "Merhaba {{name}},\n\n{{event}} için {{category}} başvurunuz alındı. Başvuru süresi boyunca bilgilerinizi güncelleyebilir ve sonucu panelinizden takip edebilirsiniz.\n\n{{link}}",
    vars: ["name", "event", "category", "link"],
  },
  acceptance: {
    subject: "Tebrikler! {{event}} için kabul edildiniz",
    body: "Merhaba {{name}},\n\n{{event}} etkinliğine kabul edildiniz. Katılımınızı {{deadline}} tarihine kadar onaylamanız gerekiyor.\n\nHesabınızı etkinleştirmek ve şifrenizi belirlemek için (bağlantı tek kullanımlıktır, {{hours}} saat geçerlidir):\n{{link}}",
    vars: ["name", "event", "deadline", "link", "hours"],
  },
  waitlisted: {
    subject: "{{event}} başvuru sonucu",
    body: "Merhaba {{name}},\n\nBaşvurunuz yedek listeye alınmıştır. Kontenjan açılması halinde size e-posta ile haber vereceğiz.",
    vars: ["name", "event"],
  },
  rejected: {
    subject: "{{event}} başvuru sonucu",
    body: "Merhaba {{name}},\n\nİlginiz için teşekkür ederiz. Bu dönem başvurunuzu kabul edemedik. Gelecek etkinliklerde başvurunuz öncelikli değerlendirilecektir.",
    vars: ["name", "event"],
  },
  password_reset: {
    subject: "Şifre sıfırlama",
    body: "Merhaba,\n\nŞifrenizi sıfırlamak için aşağıdaki bağlantıyı kullanın. Bağlantı {{minutes}} dakika geçerlidir ve tek kullanımlıktır.\n\n{{link}}\n\nBu isteği siz yapmadıysanız hesabınız güvendedir; bu e-postayı yok sayın.",
    vars: ["link", "minutes"],
  },
  announcement: {
    subject: "[{{event}}] {{title}}",
    body: "{{body}}\n\n{{link}}",
    vars: ["event", "title", "body", "link"],
  },
  reminder: {
    subject: "[{{event}}] Hatırlatma: {{title}}",
    body: "Merhaba {{name}},\n\n{{body}}\n\n{{link}}",
    vars: ["event", "title", "name", "body", "link"],
  },
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function fill(tpl: string, vars: Record<string, string>, html: boolean) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    const v = vars[k] ?? "";
    return html ? escapeHtml(v) : v;
  });
}

export async function renderTemplate(key: keyof typeof DEFAULT_TEMPLATES | string, vars: Record<string, string>) {
  const def = DEFAULT_TEMPLATES[key];
  const override = await db.emailTemplate.findUnique({ where: { key } });
  const subject = fill(override?.subject ?? def?.subject ?? key, vars, false).replace(/[\r\n]/g, " ");
  const body = override?.body ?? def?.body ?? "";
  const text = fill(body, vars, false);
  // Değişkenler HTML-escape edilir; bağlantılar ayrıca tıklanabilir yapılır
  const htmlBody = escapeHtml(body)
    .replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
      const v = vars[k] ?? "";
      return /^https?:\/\//.test(v) && k === "link" ? `<a href="${escapeHtml(v)}">${escapeHtml(v)}</a>` : escapeHtml(v);
    })
    .replace(/\n/g, "<br>");
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;padding:24px;line-height:1.6">${htmlBody}</div>`;
  return { subject, text, html };
}
