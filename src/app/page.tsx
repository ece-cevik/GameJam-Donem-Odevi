import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import { db } from "@/server/db";
import { ButtonLink } from "@/components/ui";
import { Countdown } from "@/components/client";
import { themeStyle } from "@/components/event-theme";
import { PixelRunner } from "@/components/pixel-runner";
import { PixelSprite } from "@/components/pixel";
import { PixelScene } from "@/components/pixel-scene";
import { WorldMap, type MapNode } from "@/components/world-map";
import { CharacterSelect } from "@/components/character-select";
import { faqSchema } from "@/lib/event-config";
import { eventPhase, fmtDate, PHASE_LABEL } from "@/lib/phase";
import { fileUrl } from "@/server/queries";

/** Açıklamayı cümle sonunda keser */
function shortText(t: string, max = 240) {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "));
  return end > 80 ? cut.slice(0, end + 1) : cut.trimEnd() + "…";
}

const DEFAULT_FAQ = [
  { q: "Kimler başvurabilir?", a: "Balıkesir Üniversitesi öğrencileri, üniversite e-postalarıyla yazılımcı ya da tasarımcı olarak başvurabilir." },
  { q: "Hiç oyun yapmadım, olur mu?", a: "Olur. Eğitim kampı temel seviyeden başlar; Unity, oyun tasarımı ve piksel sanat anlatılır." },
  { q: "Takımları kim kuruyor?", a: "Platform, seçim puanlarına göre dengeli takımlar önerir: 2 yazılımcı + 1 tasarımcı." },
  { q: "Ödül var mı?", a: "Demo Day'de jüri puanıyla ilk 3 takım ödül alır; halkın favorisi de seçilir." },
];

export default async function Home() {
  const [events, stats, games] = await Promise.all([
    db.event.findMany({ where: { status: { in: ["PUBLISHED", "ARCHIVED"] } }, orderBy: [{ year: "desc" }, { jamStart: "desc" }], include: { activeTheme: true } }),
    Promise.all([db.application.count(), db.team.count(), db.game.count({ where: { publishedAt: { not: null } } }), db.event.count({ where: { status: { not: "DRAFT" } } })]),
    db.game.findMany({
      where: { publishedAt: { not: null } },
      orderBy: { publishedAt: "desc" },
      take: 6,
      include: { finalVersion: true, team: { select: { name: true } }, event: { select: { name: true, year: true } }, awards: { include: { category: true }, orderBy: { rank: "asc" } } },
    }),
  ]);
  const active = events.filter((e) => e.status === "PUBLISHED");
  const featured = active.find((e) => eventPhase(e) === "APPLICATION") ?? active[0];
  const now = new Date();
  const phase = featured ? eventPhase(featured) : null;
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

  const st = (start: Date, end: Date): MapNode["state"] => (now > end ? "done" : now >= start ? "current" : "locked");
  const nodes: MapNode[] = featured
    ? [
        { key: "basvuru", label: "Başvuru", sprite: "participant", date: `${fmtDate(featured.applicationStart)} – ${fmtDate(featured.applicationEnd)}`, state: st(featured.applicationStart, featured.applicationEnd), text: "Üniversite e-postanla doğrula, formu doldur, transkriptini yükle. Şifre gerekmez.", bullets: ["Yazılımcı ya da tasarımcı", "Transkript (PDF, ≤10 MB)", "Durumunu anlık izle"] },
        { key: "secim", label: "Seçim", sprite: "organizer", date: `${fmtDate(featured.applicationEnd)} – ${fmtDate(featured.trainingStart)}`, state: st(featured.applicationEnd, featured.trainingStart), text: "Organizatörler başvuruları ağırlıklı kriterlerle bağımsız puanlar; asil ve yedek listeler oluşur.", bullets: ["2. ve 3. sınıfa öncelik", "Asil + yedek liste", "E-postayla davet ve onay"] },
        { key: "egitim", label: "Eğitim kampı", sprite: "instructor", date: `${fmtDate(featured.trainingStart)} – ${fmtDate(featured.trainingEnd)}`, state: st(featured.trainingStart, featured.trainingEnd), text: "Unity, oyun tasarımı ve piksel sanat eğitimleri. Yoklama süreli QR kodla alınır.", bullets: ["QR yoklama", "Materyal ve soru-cevap", "Yaratıcı girdiler"] },
        { key: "jam", label: "Game Jam", sprite: "controller", date: `${fmtDate(featured.jamStart)} – ${fmtDate(featured.jamEnd)}`, state: st(featured.jamStart, featured.jamEnd), text: "Tema tam zamanında açılır. 2 yazılımcı + 1 tasarımcıdan oluşan takımlar 48 saatte oyununu çıkarır.", bullets: ["Gizli tema açılışı", "Görevler ve devlog", "Sürümlü oyun teslimi"] },
        { key: "demo", label: "Demo Day", sprite: "trophy", date: fmtDate(featured.resultsAt), state: st(featured.jamEnd, featured.resultsAt), text: "Jüri oyunları güvenli alanda oynar ve puanlar. İlk 3 takım ödül alır, katılımcılar QR doğrulamalı sertifika alır.", bullets: ["Kriter bazlı jüri", "Halkın favorisi", "Doğrulanabilir sertifika"] },
      ]
    : [];
  if (featured && phase === "RESULTS") nodes[4]!.state = "done";
  const faqParsed = featured ? faqSchema.catch([]).parse(featured.faq) : [];
  const faq = faqParsed.length ? faqParsed : DEFAULT_FAQ;
  const [appCount, teamCount, gameCount, eventCount] = stats;

  return (
    <div className="space-y-20">
      {/* ───── Kahraman ───── */}
      <section className="glass relative -mx-1 overflow-hidden px-6 pb-[170px] pt-10 md:px-12 md:pb-[220px] md:pt-14 fade-up" style={featured ? themeStyle(featured.activeTheme) : undefined}>
        <PixelScene />
        <div className="relative grid items-center gap-10 md:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="font-pixel text-sm text-accent">
              PLAYER 1 · {phase ? PHASE_LABEL[phase].toLocaleUpperCase("tr") : "HAZIR"}<span className="pixel-blink">_</span>
            </p>
            <h1 className="mt-3 font-pixel text-5xl leading-[1.05] tracking-wide md:text-7xl">
              Oyununu yap,
              <br />
              <span className="text-brand">seviyeyi geç.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base text-muted md:text-lg">
              {(featured && shortText(featured.description)) ?? "Balıkesir Üniversitesi Teknokent'te eğitim kampı, 48 saatlik Game Jam ve Demo Day."}
            </p>
            {featured && (
              <div className="mt-5 flex flex-wrap gap-4 font-pixel text-sm text-muted">
                <span className="flex items-center gap-1.5"><MapPin className="size-4" />{featured.location}</span>
                <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{fmtDate(featured.trainingStart)} – {fmtDate(featured.jamEnd)}</span>
              </div>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              {featured && phase === "APPLICATION" && (
                <ButtonLink href={`/basvuru/${featured.slug}`} className="h-12 px-6 text-base">
                  ▶ PRESS START: Başvur
                </ButtonLink>
              )}
              {featured && <ButtonLink href={`/etkinlik/${featured.slug}`} variant="secondary" className="h-12 px-6 text-base">{featured.name}</ButtonLink>}
              <ButtonLink href="#bonus" variant="secondary" className="h-12 px-6 text-base">Mini oyunu oyna</ButtonLink>
            </div>
          </div>
          <div className="flex flex-col items-start gap-6 md:items-end">
            {nextMilestone && <Countdown to={nextMilestone[0].toISOString()} label={nextMilestone[1]} />}
          </div>
        </div>
      </section>

      {/* ───── Skor tablosu ───── */}
      <section aria-label="Rakamlarla Game Jam" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["BAŞVURU", appCount, "heart"],
          ["TAKIM", teamCount, "participant"],
          ["OYUN", gameCount, "controller"],
          ["ETKİNLİK", eventCount, "trophy"],
        ].map(([l, v, sp]) => (
          <div key={l as string} className="glass flex items-center gap-4 p-4">
            <PixelSprite name={sp as "heart"} size={4} />
            <div>
              <div className="font-pixel text-3xl tabular-nums">{String(v).padStart(3, "0")}</div>
              <div className="font-pixel text-xs text-muted">{l as string}</div>
            </div>
          </div>
        ))}
      </section>

      {/* ───── Dünya haritası ───── */}
      {featured && (
        <section id="harita" aria-labelledby="harita-baslik" className="scroll-mt-20">
          <p className="font-pixel text-xs text-accent">WORLD 1 · {featured.name.toLocaleUpperCase("tr")}</p>
          <h2 id="harita-baslik" className="mb-1 font-pixel text-3xl tracking-wide">Başvurudan sertifikaya beş seviye</h2>
          <p className="mb-6 text-muted">Bir seviyeye bas, o aşamada neler olduğunu gör.</p>
          <WorldMap nodes={nodes} />
        </section>
      )}

      {/* ───── Karakter seçimi ───── */}
      <section aria-labelledby="karakter" className="scroll-mt-20">
        <p className="font-pixel text-xs text-accent">CHARACTER SELECT</p>
        <h2 id="karakter" className="mb-1 font-pixel text-3xl tracking-wide">Herkesin kendi ekranı var</h2>
        <p className="mb-6 text-muted">Platformda her rol yalnızca kendi işine ve kendi verisine erişir.</p>
        <CharacterSelect />
      </section>

      {/* ───── Bonus seviye ───── */}
      <section id="bonus" aria-labelledby="mini-oyun" className="scroll-mt-20">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-pixel text-xs text-accent">BONUS LEVEL</p>
            <h2 id="mini-oyun" className="font-pixel text-3xl tracking-wide">Mola ver: Bug Kaçışı</h2>
            <p className="mt-1 text-muted">Teslim saatine yetiş! Bug&apos;ların üzerinden zıpla, altınları topla. <kbd className="font-pixel border-2 border-line px-1.5 text-xs">Space</kbd> / <kbd className="font-pixel border-2 border-line px-1.5 text-xs">↑</kbd> ya da dokun.</p>
          </div>
          <div className="flex items-center gap-2"><PixelSprite name="bug" size={3} /><PixelSprite name="coin" size={3} /></div>
        </div>
        <PixelRunner />
      </section>

      {/* ───── Arcade salonu ───── */}
      {games.length > 0 && (
        <section id="arcade" aria-labelledby="arcade-baslik" className="scroll-mt-20">
          <p className="font-pixel text-xs text-accent">ARCADE</p>
          <h2 id="arcade-baslik" className="mb-1 font-pixel text-3xl tracking-wide">Jam&apos;den çıkan oyunlar</h2>
          <p className="mb-6 text-muted">Önceki etkinliklerde takımların yaptığı oyunlar. HTML5 olanları tarayıcıda oynayabilirsin.</p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => {
              const v = g.finalVersion;
              const top = g.awards[0];
              return (
                <Link key={g.id} href={`/oyunlar/${g.slug}`} className="group block">
                  {/* oyun salonu kabini */}
                  <div className="glass p-3 transition-transform group-hover:-translate-y-1">
                    <div className="flex items-center justify-between bg-brand px-2 py-1 font-pixel text-xs text-white">
                      <span className="truncate">{v?.title ?? g.team.name}</span>
                      {top && <span className="flex items-center gap-1"><PixelSprite name="trophy" size={1.5} />{top.rank}.</span>}
                    </div>
                    <div className="relative aspect-video overflow-hidden border-4 border-[#0a1428] bg-[#0a1428]">
                      {v?.coverFileId ? (
                        <img src={fileUrl(v.coverFileId)!} alt="" className="size-full object-cover" />
                      ) : (
                        <div className="grid size-full place-items-center"><PixelSprite name="controller" size={6} /></div>
                      )}
                      <span className="absolute inset-0 grid place-items-center bg-black/50 font-pixel text-lg text-white opacity-0 transition-opacity group-hover:opacity-100">▶ OYNA</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-pixel text-muted">{g.team.name} · {g.event.year}</span>
                      {v?.genre && <span className="border-2 border-line px-1.5 font-pixel text-[10px] text-muted">{v.genre}</span>}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* ───── Etkinlik kartuşları ───── */}
      <section aria-labelledby="etkinlikler">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="font-pixel text-xs text-accent">SAVE FILES</p>
            <h2 id="etkinlikler" className="font-pixel text-3xl tracking-wide">Etkinlikler</h2>
          </div>
          <Link href="/arsiv" className="font-pixel text-sm text-brand">Tüm arşiv ▸</Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {events.slice(0, 8).map((e) => {
            const p = eventPhase(e);
            return (
              <Link key={e.id} href={`/etkinlik/${e.slug}`} style={themeStyle(e.activeTheme)} className="group block">
                {/* kartuş */}
                <div className="px-corners bg-brand p-2 pb-0 transition-transform group-hover:-translate-y-1">
                  <div className="bg-[#0a1428] p-1">
                    <div className="bg-elev p-3">
                      <div className="flex items-center justify-between font-pixel text-xs text-muted"><span>{e.year}</span><span className={p === "ARCHIVED" || p === "RESULTS" ? "text-ok" : "text-accent"}>{PHASE_LABEL[p]}</span></div>
                      <h3 className="mt-1 line-clamp-2 min-h-[2.6em] font-pixel text-base leading-tight group-hover:text-brand">{e.name}</h3>
                    </div>
                  </div>
                  <div aria-hidden className="flex justify-center gap-1.5 py-2">
                    {Array.from({ length: 7 }, (_, i) => <span key={i} className="h-3 w-2 bg-[#0a1428]/50" />)}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ───── SSS: NPC diyalogları ───── */}
      <section aria-labelledby="sss" className="grid gap-8 md:grid-cols-[220px_1fr]">
        <div>
          <p className="font-pixel text-xs text-accent">NPC</p>
          <h2 id="sss" className="font-pixel text-3xl tracking-wide">Sorular</h2>
          <PixelSprite name="organizer" size={8} className="pixel-float mt-6 hidden md:block" />
        </div>
        <div className="space-y-3">
          {faq.map((f) => (
            <details key={f.q} className="px-dialog group p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-pixel">
                {f.q}
                <span className="text-accent transition-transform group-open:rotate-90">▶</span>
              </summary>
              <p className="mt-3 text-sm text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {featured && phase === "APPLICATION" && (
        <section className="px-dialog flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="font-pixel text-xs text-accent">CONTINUE?</p>
            <p className="font-pixel text-2xl">Bir sonraki oyun seninki olsun.</p>
          </div>
          <ButtonLink href={`/basvuru/${featured.slug}`} className="h-12 px-6 text-base">Başvur <ArrowRight className="size-4" /></ButtonLink>
        </section>
      )}
    </div>
  );
}
