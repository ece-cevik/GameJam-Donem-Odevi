export type Phase = "UPCOMING" | "APPLICATION" | "SELECTION" | "TRAINING" | "JAM" | "JUDGING" | "RESULTS" | "ARCHIVED" | "DRAFT";

export type PhaseDates = {
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  applicationStart: Date;
  applicationEnd: Date;
  trainingStart: Date;
  trainingEnd: Date;
  jamStart: Date;
  jamEnd: Date;
  resultsAt: Date;
};

export function eventPhase(e: PhaseDates, now = new Date()): Phase {
  if (e.status === "DRAFT") return "DRAFT";
  if (e.status === "ARCHIVED") return "ARCHIVED";
  const t = now.getTime();
  if (t < e.applicationStart.getTime()) return "UPCOMING";
  if (t <= e.applicationEnd.getTime()) return "APPLICATION";
  if (t < e.trainingStart.getTime()) return "SELECTION";
  if (t < e.jamStart.getTime()) return "TRAINING";
  if (t <= e.jamEnd.getTime()) return "JAM";
  if (t < e.resultsAt.getTime()) return "JUDGING";
  return "RESULTS";
}

export const PHASE_LABEL: Record<Phase, string> = {
  DRAFT: "Taslak",
  UPCOMING: "Yakında",
  APPLICATION: "Başvurular açık",
  SELECTION: "Değerlendirme",
  TRAINING: "Eğitim kampı",
  JAM: "Game Jam sürüyor",
  JUDGING: "Jüri değerlendirmesi",
  RESULTS: "Sonuçlar açıklandı",
  ARCHIVED: "Arşiv",
};

export const ROLE_LABEL = {
  ORGANIZER: "Organizatör",
  INSTRUCTOR: "Eğitmen",
  ASSISTANT: "Yardımcı eğitmen",
  JURY: "Jüri",
  PARTICIPANT: "Katılımcı",
} as const;

export const CATEGORY_LABEL = { PROGRAMMER: "Yazılımcı", DESIGNER: "Tasarımcı" } as const;

export const APP_STATUS_LABEL = {
  SUBMITTED: "Değerlendiriliyor",
  WAITLISTED: "Yedek listede",
  INVITED: "Kabul edildi – onay bekleniyor",
  CONFIRMED: "Katılım onaylandı",
  DECLINED: "Katılımı reddetti",
  EXPIRED: "Onay süresi doldu",
  REJECTED: "Reddedildi",
  WITHDRAWN: "Geri çekildi",
} as const;

const tz = "Europe/Istanbul";
export const fmtDate = (d: Date | string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: tz }).format(new Date(d));
export const fmtDateTime = (d: Date | string) =>
  new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(d));
export const fmtMoney = (n: number | string) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n));

/** <input type="datetime-local"> değerleri Türkiye saatiyle (UTC+3, yaz saati yok) yorumlanır */
export const toLocalInput = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const t = new Date(new Date(d).getTime() + 3 * 3600_000);
  return t.toISOString().slice(0, 16);
};
export const fromLocalInput = (s: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? `${s}:00+03:00` : /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00+03:00` : s);
