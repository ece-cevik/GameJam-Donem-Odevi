import "server-only";
import { AppError } from "./errors";

/**
 * Demo modu (DEMO_MODE=1): herkese açık tanıtım sitesinde ziyaretçiler şifresiz olarak
 * önceden tanımlı sentetik hesaplarla gezinebilir. Bu hesaplar SALT OKUNURDUR: hiçbir
 * sunucu eylemi veri değiştiremez. Hesap listesi sabittir (istemciden e-posta alınmaz).
 */
export const DEMO_ACCOUNTS = {
  organizator: { email: "organizator@demo.gamejam.test", label: "Organizatör", hint: "Başvurular, takımlar, jüri, raporlar", sprite: "organizer" },
  katilimci: { email: "katilimci@ogr.balikesir.edu.tr", label: "Katılımcı", hint: "Takım alanı, eğitimler, oyun teslimi", sprite: "participant" },
  egitmen: { email: "egitmen@demo.gamejam.test", label: "Eğitmen", hint: "Eğitimler, yoklama, hakediş", sprite: "instructor" },
  juri: { email: "juri@demo.gamejam.test", label: "Jüri", hint: "Oyunları puanlama", sprite: "jury" },
  admin: { email: "admin@demo.gamejam.test", label: "Sistem yöneticisi", hint: "Kullanıcılar ve tüm etkinlikler", sprite: "controller" },
} as const;
export type DemoKey = keyof typeof DEMO_ACCOUNTS;

const DEMO_EMAILS: Set<string> = new Set(Object.values(DEMO_ACCOUNTS).map((a) => a.email));

export const isDemoMode = () => process.env.DEMO_MODE === "1";
export const isDemoActor = (actor: { email: string } | null | undefined) => !!actor && isDemoMode() && DEMO_EMAILS.has(actor.email);

export function assertNotDemo(actor: { email: string } | null | undefined) {
  if (isDemoActor(actor)) throw new AppError("FORBIDDEN", "Demo modunda gezinebilirsin ama değişiklik kaydedilmez.");
}
