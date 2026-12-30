import { existsSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ARCHIVE, archiveYear } from "@/lib/archive-data";
import { PixelSprite } from "@/components/pixel";

export function generateStaticParams() {
  return ARCHIVE.map((a) => ({ yil: String(a.year) }));
}

export async function generateMetadata({ params }: { params: Promise<{ yil: string }> }) {
  const { yil } = await params;
  const a = archiveYear(Number(yil));
  return { title: a ? `GameJam ${a.year} arşivi` : "Arşiv" };
}

const MEDAL = { 1: { label: "1.", color: "#facc15" }, 2: { label: "2.", color: "#cbd5e1" }, 3: { label: "3.", color: "#f59e0b" } } as const;

function hasFile(src: string) {
  return existsSync(path.join(process.cwd(), "public", src));
}

export default async function ArchiveYearPage({ params }: { params: Promise<{ yil: string }> }) {
  const { yil } = await params;
  if (!/^\d{4}$/.test(yil)) notFound();
  const a = archiveYear(Number(yil));
  if (!a) notFound();
  const photos = a.photos.filter((p) => hasFile(p.src));
  const idx = ARCHIVE.findIndex((x) => x.year === a.year);
  const newer = ARCHIVE[idx - 1];
  const older = ARCHIVE[idx + 1];

  return (
    <div className="space-y-10">
      <nav className="flex flex-wrap items-center gap-2 font-pixel text-sm" aria-label="Yıllar">
        <Link href="/arsiv" className="text-muted hover:text-brand">← Arşiv</Link>
        <span className="text-muted">/</span>
        {ARCHIVE.map((x) => (
          <Link key={x.year} href={`/arsiv/${x.year}`} aria-current={x.year === a.year ? "page" : undefined}
            className={`px-btn !h-8 !px-3 text-xs ${x.year === a.year ? "" : "!bg-bg-elev !text-fg"}`}>{x.year}</Link>
        ))}
      </nav>

      <header className="glass px-corners relative overflow-hidden p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="font-pixel text-sm text-accent">LEVEL {a.year} · {a.edition}</p>
            <h1 className="mt-2 font-pixel text-3xl sm:text-4xl">{a.title}</h1>
            {(a.dates || a.place) && <p className="mt-2 text-sm text-muted">{[a.dates, a.place].filter(Boolean).join(" · ")}</p>}
            <p className="mt-4 leading-relaxed">{a.summary}</p>
          </div>
          <PixelSprite name="trophy" size={8} className="shrink-0 animate-[pixel-float_3s_steps(4)_infinite]" title="Kupa" />
        </div>
        {a.stats.length > 0 && (
          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {a.stats.map((s) => (
              <div key={s.label} className="border-2 border-line bg-bg p-3">
                <dt className="text-xs text-muted">{s.label}</dt>
                <dd className="font-pixel text-2xl text-brand">{s.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      <section aria-labelledby="kazananlar">
        <h2 id="kazananlar" className="mb-4 font-pixel text-2xl">Kazanan takımlar</h2>
        {a.winners.length ? (
          <ol className="grid gap-4 md:grid-cols-3">
            {a.winners.map((w) => (
              <li key={w.rank} className="glass relative p-5" style={{ borderTopColor: MEDAL[w.rank].color, borderTopWidth: 6 }}>
                <div className="flex items-center gap-3">
                  <span className="font-pixel text-3xl" style={{ color: MEDAL[w.rank].color }}>{MEDAL[w.rank].label}</span>
                  <h3 className="font-pixel text-xl">{w.team}</h3>
                </div>
                {w.members?.length ? (
                  <ul className="mt-3 space-y-1 text-sm">
                    {w.members.map((m) => <li key={m} className="flex items-center gap-2"><PixelSprite name="star" size={2} />{m}</li>)}
                  </ul>
                ) : null}
                {w.note && <p className="mt-2 text-xs text-muted">{w.note}</p>}
              </li>
            ))}
          </ol>
        ) : <Empty text="Kazanan takımlar henüz eklenmedi." />}
      </section>

      <section aria-labelledby="foto">
        <h2 id="foto" className="mb-4 font-pixel text-2xl">Fotoğraflar</h2>
        {photos.length ? (
          <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
            {photos.map((p) => (
              <figure key={p.src} className="glass mb-4 break-inside-avoid overflow-hidden p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={p.alt} loading="lazy" className="w-full" />
                <figcaption className="px-1 pt-2 text-xs text-muted">{p.alt} · Fotoğraf: {p.credit}</figcaption>
              </figure>
            ))}
          </div>
        ) : <Empty text="Bu yılın fotoğrafları henüz eklenmedi." />}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="egitmen">
          <h2 id="egitmen" className="mb-4 font-pixel text-2xl">Eğitmenler</h2>
          {a.instructors.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {a.instructors.map((i) => (
                <li key={i.name} className="glass flex items-center gap-3 p-3">
                  <PixelSprite name="instructor" size={3} />
                  <div><p className="font-medium">{i.name}</p>{i.org && <p className="text-xs text-muted">{i.org}</p>}</div>
                </li>
              ))}
            </ul>
          ) : <Empty text="Eğitmen bilgisi henüz eklenmedi." />}
        </section>
        <section aria-labelledby="juri">
          <h2 id="juri" className="mb-4 font-pixel text-2xl">Jüri</h2>
          {a.jury.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {a.jury.map((j) => (
                <li key={j} className="glass flex items-center gap-3 p-3"><PixelSprite name="jury" size={3} /><p className="font-medium">{j}</p></li>
              ))}
            </ul>
          ) : <Empty text="Jüri üyeleri kaynakta yer almıyor." />}
        </section>
      </div>

      {a.trainings.length > 0 && (
        <section aria-labelledby="egitim">
          <h2 id="egitim" className="mb-4 font-pixel text-2xl">Eğitim programı</h2>
          <ol className="glass divide-y-2 divide-line">
            {a.trainings.map((t, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 p-3 text-sm">
                <span className="w-24 shrink-0 font-pixel text-accent">{t.date ?? "—"}</span>
                <span className="flex-1">{t.topic}</span>
                {t.who && <span className="text-muted">{t.who}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {a.sources.length > 0 && (
        <footer className="text-xs text-muted">
          <p className="font-pixel text-sm text-fg">Kaynaklar</p>
          <ul className="mt-1 list-inside list-disc">
            {a.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-brand">{s.label}</a></li>)}
          </ul>
          <p className="mt-2">Bilgiler ve fotoğraflar Balıkesir Teknokent ile Balıkesir Üniversitesi&apos;nin kamuya açık sayfalarından alınmıştır.</p>
        </footer>
      )}

      <nav className="flex justify-between font-pixel text-sm" aria-label="Önceki ve sonraki yıl">
        {older ? <Link href={`/arsiv/${older.year}`} className="hover:text-brand">← {older.year}</Link> : <span />}
        {newer ? <Link href={`/arsiv/${newer.year}`} className="hover:text-brand">{newer.year} →</Link> : <span />}
      </nav>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="glass border-dashed p-5 text-sm text-muted">{text}</p>;
}
