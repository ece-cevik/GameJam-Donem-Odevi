import type { CSSProperties, ReactNode } from "react";
import { FONT_VAR } from "@/lib/fonts";

type Theme = { primaryColor: string; accentColor: string; bgColor: string; fontFamily: string } | null | undefined;
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Etkinlik temasını CSS değişkenleriyle uygular. Değerler DB'de doğrulanmış olsa da burada tekrar kontrol edilir (CSS injection önlemi). */
export function themeStyle(t: Theme): CSSProperties {
  if (!t) return {};
  const s: Record<string, string> = {};
  if (HEX.test(t.primaryColor)) s["--brand"] = t.primaryColor;
  if (HEX.test(t.accentColor)) s["--accent"] = t.accentColor;
  if (FONT_VAR[t.fontFamily]) s["--font-event"] = FONT_VAR[t.fontFamily]!;
  return s as CSSProperties;
}

export function EventTheme({ theme, children, className }: { theme: Theme; children: ReactNode; className?: string }) {
  return (
    <div style={themeStyle(theme)} className={className}>
      <div className="font-sans">{children}</div>
    </div>
  );
}
