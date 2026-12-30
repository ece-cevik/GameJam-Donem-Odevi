import Link from "next/link";
import { db } from "@/server/db";
import { Badge, PageHeader, inputCls } from "@/components/ui";
import { themeStyle } from "@/components/event-theme";
import { eventPhase, fmtDate, PHASE_LABEL } from "@/lib/phase";
import { ARCHIVE } from "@/lib/archive-data";
import { PixelSprite } from "@/components/pixel";

export const metadata = { title: "Etkinlik arşivi" };

export default async function Archive({ searchParams }: { searchParams: Promise<{ q?: string; yil?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const year = Number(sp.yil) || undefined;
  const [events, years] = await Promise.all([
    db.event.findMany({
      where: { status: { in: ["PUBLISHED", "ARCHIVED"] }, ...(year ? { year } : {}), ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { jamTheme: { contains: q, mode: "insensitive" }, themeRevealAt: { lte: new Date() } }] } : {}) },
      orderBy: [{ year: "desc" }, { jamStart: "desc" }],
      include: { activeTheme: true, _count: { select: { games: { where: { publishedAt: { not: null } } }, teams: true } } },
    }),
    db.event.findMany({ where: { status: { in: ["PUBLISHED", "ARCHIVED"] } }, select: { year: true }, distinct: ["year"], orderBy: { year: "desc" } }),
  ]);
  return (
    <div>
      <PageHeader title="GameJam arşivi" subtitle="Balıkesir Teknokent Oyun Geliştirme Kampı + GameJam'in her yılı: fotoğraflar, eğitmenler ve kazanan takımlar." />
      <section aria-labelledby="yilliklar" className="mb-12">
        <h2 id="yilliklar" className="sr-only">Yıllar</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {ARCHIVE.map((a) => (
            <Link key={a.year} href={`/arsiv/${a.year}`} className="glass px-corners group relative p-5 hover:border-brand">
              <div className="flex items-center justify-between">
                <span className="font-pixel text-4xl text-brand">{a.year}</span>
                <PixelSprite name={a.winners.length ? "trophy" : "cartridge"} size={4} />
              </div>
              <p className="mt-1 font-pixel text-sm text-accent">{a.edition}</p>
              <h3 className="mt-2 font-semibold group-hover:text-brand">{a.title}</h3>
              <p className="mt-2 text-sm text-muted">
                {a.winners.length ? `Şampiyon: ${a.winners.find((w) => w.rank === 1)?.team}` : "Bilgiler yakında"}
                {a.instructors.length ? ` · ${a.instructors.length} eğitmen` : ""}
              </p>
              <span className="mt-4 inline-block font-pixel text-xs group-hover:text-brand">Sayfayı aç ▶</span>
            </Link>
          ))}
        </div>
      </section>
      <h2 className="mb-4 font-pixel text-2xl">Platformdaki etkinlikler</h2>
      <form className="mb-6 flex flex-wrap gap-2" role="search">
        <label className="sr-only" htmlFor="q">Ara</label>
        <input id="q" name="q" defaultValue={q} placeholder="Etkinlik, tema ara…" className={`${inputCls} max-w-xs`} />
        <label className="sr-only" htmlFor="yil">Yıl</label>
        <select id="yil" name="yil" defaultValue={year ?? ""} className={`${inputCls} max-w-[140px]`}>
          <option value="">Tüm yıllar</option>
          {years.map((y) => <option key={y.year} value={y.year}>{y.year}</option>)}
        </select>
        <button className="h-10 rounded-none bg-brand px-4 text-sm font-medium text-white">Filtrele</button>
      </form>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {events.map((e) => (
          <Link key={e.id} href={`/etkinlik/${e.slug}`} style={themeStyle(e.activeTheme)} className="glass group rounded-none p-5 hover:border-brand/60">
            <div className="mb-3 h-1.5 w-16 rounded-full bg-gradient-to-r from-brand to-accent" />
            <div className="flex items-center justify-between text-xs text-muted"><span className="font-mono">{e.year}</span><Badge>{PHASE_LABEL[eventPhase(e)]}</Badge></div>
            <h2 className="mt-2 font-semibold group-hover:text-brand">{e.name}</h2>
            <p className="mt-1 text-sm text-muted">{fmtDate(e.trainingStart)} – {fmtDate(e.jamEnd)}</p>
            <p className="mt-3 text-xs text-muted">{e._count.teams} takım · {e._count.games} yayınlanan oyun</p>
          </Link>
        ))}
        {!events.length && <p className="text-muted">Sonuç bulunamadı.</p>}
      </div>
    </div>
  );
}
