import Link from "next/link";
import { ArrowRight, CalendarDays, Code2, MapPin, Palette, Trophy, Users } from "lucide-react";
import { db } from "@/server/db";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { Countdown } from "@/components/client";
import { themeStyle } from "@/components/event-theme";
import { PixelRunner } from "@/components/pixel-runner";
import { PixelBar, PixelSprite } from "@/components/pixel";
import { eventPhase, fmtDate, PHASE_LABEL } from "@/lib/phase";
import { fileUrl } from "@/server/queries";

export default async function Home() {
  const events = await db.event.findMany({ where: { status: { in: ["PUBLISHED", "ARCHIVED"] } }, orderBy: [{ year: "desc" }, { jamStart: "desc" }], include: { activeTheme: true } });
  const active = events.filter((e) => e.status === "PUBLISHED");
  const featured = active.find((e) => eventPhase(e) === "APPLICATION") ?? active[0];
  const now = new Date();
  const nextMilestone = featured
    ? ([
        [featured.applicationStart, "Başvurular açılıyor"],
        [featured.applicationEnd, "Başvuruların kapanmasına"],
        [featured.trainingStart, "Eğitim kampına"],
        [featured.jamStart, "Game Jam başlangıcına"],
        [featured.jamEnd, "Teslim son tarihine"],
        [featured.resultsAt, "Sonuçların açıklanmasına"],
      ] as const).find(([d]) => d > now)
    : undefined;

  return (
    <div className="space-y-16">
      {featured ? (
        <section style={themeStyle(featured.activeTheme)} className="relative overflow-hidden rounded-3xl border border-line p-8 md:p-12 ring-brand fade-up">
          {featured.activeTheme?.coverFileId && <img src={fileUrl(featured.activeTheme.coverFileId)!} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-20" />}
          <div className="absolute -right-24 -top-24 -z-10 size-96 rounded-full bg-brand/30 blur-3xl" />
          {/* Piksel süslemeler (dekoratif) */}
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-0 hidden md:block">
            <PixelSprite name="coin" size={4} className="pixel-float absolute right-[8%] top-10" />
            <PixelSprite name="heart" size={4} className="pixel-float-slow absolute right-[30%] top-6" />
            <PixelSprite name="star" size={3} className="pixel-float absolute bottom-10 right-[24%]" />
            <PixelSprite name="controller" size={5} className="pixel-float-slow absolute bottom-8 right-[6%]" />
          </div>
          <div className="grid items-center gap-10 md:grid-cols-[1.4fr_1fr]">
            <div>
              <div className="flex items-center gap-3">
                <Badge tone="brand">{PHASE_LABEL[eventPhase(featured)]}</Badge>
                <span className="pixel-kicker text-xs text-muted">PLAYER 1 · READY<span className="pixel-blink">_</span></span>
              </div>
              <h1 className="mt-4 text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">
                {featured.name.split(" ").slice(0, -2).join(" ")} <span className="text-gradient">{featured.name.split(" ").slice(-2).join(" ")}</span>
              </h1>
              <p className="mt-4 max-w-xl text-muted">{featured.description.slice(0, 260)}</p>
              <div className="mt-5 flex flex-wrap gap-4 text-sm text-muted">
                <span className="flex items-center gap-1.5"><MapPin className="size-4" />{featured.location}</span>
                <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{fmtDate(featured.trainingStart)} – {fmtDate(featured.jamEnd)}</span>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                {eventPhase(featured) === "APPLICATION" && <ButtonLink href={`/basvuru/${featured.slug}`}>Hemen başvur <ArrowRight className="size-4" /></ButtonLink>}
                <ButtonLink href={`/etkinlik/${featured.slug}`} variant="secondary">Etkinlik detayları</ButtonLink>
              </div>
            </div>
            {nextMilestone && <Countdown to={nextMilestone[0].toISOString()} label={nextMilestone[1]} />}
          </div>
        </section>
      ) : (
        <Card><p className="text-muted">Şu anda yayında bir etkinlik yok.</p></Card>
      )}

      <section aria-labelledby="mini-oyun">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="pixel-kicker text-xs text-accent">BONUS LEVEL</p>
            <h2 id="mini-oyun" className="text-2xl font-semibold tracking-tight">Mola ver: Bug Kaçışı</h2>
            <p className="mt-1 text-sm text-muted">Teslim saatine yetiş! Bug&apos;ların üzerinden zıpla, altınları topla. <kbd className="pixel-kicker rounded border border-line px-1.5 text-xs">Space</kbd> / <kbd className="pixel-kicker rounded border border-line px-1.5 text-xs">↑</kbd> ya da dokun.</p>
          </div>
          <div className="flex items-center gap-2 text-muted"><PixelSprite name="bug" size={3} /><PixelSprite name="coin" size={3} /></div>
        </div>
        <PixelRunner />
      </section>

      <section aria-labelledby="how">
        <p className="pixel-kicker text-xs text-accent">WORLD 1</p>
        <h2 id="how" className="mb-6 text-2xl font-semibold tracking-tight">Nasıl işliyor?</h2>
        <ol className="grid gap-4 md:grid-cols-4">
          {[
            [Users, "Başvuru & seçim", "BAÜN öğrencileri yazılımcı veya tasarımcı olarak başvurur; organizatörler puanlayarak seçer."],
            [Code2, "Eğitim kampı", "Seçilen katılımcılar oyun geliştirme eğitimlerine QR yoklamayla katılır."],
            [Palette, "Game Jam", "2 yazılımcı + 1 tasarımcıdan oluşan takımlar, açıklanan temayla oyununu geliştirir."],
            [Trophy, "Demo Day", "Jüri değerlendirir, ilk 3 takım ve halkın favorisi ödüllendirilir."],
          ].map(([Icon, t, d], i) => {
            const I = Icon as typeof Users;
            return (
              <li key={i} className="glass rounded-2xl p-5">
                <div className="mb-3 flex items-center gap-2"><span className="grid size-9 place-items-center rounded-xl bg-brand/15 text-brand"><I className="size-4" /></span><span className="pixel-kicker text-xs text-muted">LVL {i + 1}</span></div>
                <h3 className="font-semibold">{t as string}</h3>
                <p className="mt-1 text-sm text-muted">{d as string}</p>
                <div className="mt-4"><PixelBar value={(i + 1) * 2 + 2} max={10} /></div>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="events">
        <div className="mb-6 flex items-end justify-between"><h2 id="events" className="text-2xl font-semibold tracking-tight">Etkinlikler</h2><Link href="/arsiv" className="text-sm text-brand">Tüm arşiv →</Link></div>
        <div className="grid gap-4 md:grid-cols-3">
          {events.slice(0, 6).map((e) => (
            <Link key={e.id} href={`/etkinlik/${e.slug}`} style={themeStyle(e.activeTheme)} className="group glass rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-brand/60">
              <div className="mb-3 h-1.5 w-16 rounded-full bg-gradient-to-r from-brand to-accent" />
              <div className="flex items-center justify-between"><span className="font-mono text-xs text-muted">{e.year}</span><Badge>{PHASE_LABEL[eventPhase(e)]}</Badge></div>
              <h3 className="mt-2 font-semibold group-hover:text-brand">{e.name}</h3>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{e.description}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
