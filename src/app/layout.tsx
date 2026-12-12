import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Gamepad2 } from "lucide-react";
import "./globals.css";
import { fontVars } from "@/lib/fonts";
import { ThemeToggle } from "@/components/client";
import { getActor } from "@/server/auth/session";
import { db } from "@/server/db";

export const metadata: Metadata = {
  title: { default: "BAÜN Game Jam", template: "%s · BAÜN Game Jam" },
  description: "Balıkesir Üniversitesi Oyun Geliştirme Kampı ve Game Jam yönetim platformu",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const actor = await getActor();
  const unread = actor ? await db.notification.count({ where: { userId: actor.id, readAt: null } }) : 0;
  return (
    <html lang="tr" className={`dark ${fontVars}`} suppressHydrationWarning>
      <head>
        {/* Tema tercihini boyamadan önce uygula (nonce'lu, CSP uyumlu) */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(t==="light"||(!t&&matchMedia("(prefers-color-scheme: light)").matches))document.documentElement.classList.remove("dark")}catch(e){}` }} />
      </head>
      <body className="min-h-dvh bg-grid font-sans">
        <a href="#main" className="skip-link">İçeriğe geç</a>
        <header className="sticky top-0 z-40 border-b border-line/70 glass">
          <nav aria-label="Ana menü" className="mx-auto flex h-14 max-w-7xl items-center gap-1 px-4">
            <Link href="/" className="mr-3 flex items-center gap-2 font-semibold tracking-tight">
              <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-brand to-accent text-white"><Gamepad2 className="size-4" /></span>
              <span className="hidden sm:inline">BAÜN<span className="text-gradient"> Game Jam</span></span>
            </Link>
            <Link href="/arsiv" className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-fg/5 hover:text-fg">Arşiv</Link>
            <Link href="/belge-dogrula" className="hidden rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-fg/5 hover:text-fg sm:inline">Belge doğrula</Link>
            <div className="ml-auto flex items-center gap-1">
              <ThemeToggle />
              {actor ? (
                <>
                  <Link href="/panel" className="relative rounded-lg px-3 py-1.5 text-sm hover:bg-fg/5">
                    Panel
                    {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-accent text-[10px] font-bold text-black" aria-label={`${unread} okunmamış bildirim`}>{unread > 9 ? "9+" : unread}</span>}
                  </Link>
                  {actor.isSystemAdmin && <Link href="/admin" className="rounded-lg px-3 py-1.5 text-sm hover:bg-fg/5">Yönetim</Link>}
                  <Link href="/hesap" className="grid size-9 place-items-center rounded-full bg-brand/15 text-sm font-semibold text-brand" aria-label="Hesabım">{actor.name.slice(0, 1).toLocaleUpperCase("tr")}</Link>
                </>
              ) : (
                <Link href="/giris" className="rounded-xl bg-brand px-4 py-1.5 text-sm font-medium text-white">Giriş</Link>
              )}
            </div>
          </nav>
        </header>
        <main id="main" className="mx-auto max-w-7xl px-4 py-8">{children}</main>
        <footer className="border-t border-line/70 py-8 text-center text-xs text-muted">
          Balıkesir Üniversitesi · Bilgisayar Mühendisliği · Oyun Geliştirme Kampı ve Game Jam
        </footer>
      </body>
    </html>
  );
}
