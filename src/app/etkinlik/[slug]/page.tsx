import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Lock, MapPin, Mail, Sparkles, Trophy } from "lucide-react";
import { db } from "@/server/db";
import { getActor } from "@/server/auth/session";
import { hasEventRole } from "@/server/auth/authz";
import { readJamTheme, resultsVisible } from "@/server/services/games";
import { fileUrl } from "@/server/queries";
import { Badge, ButtonLink, Card, cx } from "@/components/ui";
import { Countdown } from "@/components/client";
import { themeStyle } from "@/components/event-theme";
import { parseEventConfig, faqSchema } from "@/lib/event-config";
import { eventPhase, fmtDate, fmtDateTime, PHASE_LABEL, ROLE_LABEL } from "@/lib/phase";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await db.event.findUnique({ where: { slug }, select: { name: true, status: true } });
  return { title: ev && ev.status !== "DRAFT" ? ev.name : "Etkinlik" };
}

export default async function EventPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tema?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const actor = await getActor();
  const ev = await db.event.findUnique({ where: { slug }, include: { activeTheme: true } });
  if (!ev) notFound();
  const isOrg = actor ? await hasEventRole(actor, ev.id, ["ORGANIZER"]) : false;
  if (ev.status === "DRAFT" && !isOrg) notFound();
  // Yayın ön izlemesi: organizatör başka bir tema sürümünü deneyebilir
  let theme = ev.activeTheme;
  if (sp.tema && isOrg) theme = (await db.eventTheme.findFirst({ where: { id: sp.tema, eventId: ev.id } })) ?? theme;

  const cfg = parseEventConfig(ev.config);
  const faq = faqSchema.catch([]).parse(ev.faq);
  const phase = eventPhase(ev);
  const [people, trainings, sponsors, jam, showResults, games, posts, stats] = await Promise.all([
    db.eventRole.findMany({ where: { eventId: ev.id, revokedAt: null, role: { in: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY"] } }, select: { role: true, user: { select: { id: true, name: true, bio: true } } } }),
    cfg.visibility.showTrainings ? db.training.findMany({ where: { eventId: ev.id }, orderBy: { startsAt: "asc" }, include: { staff: { include: { user: { select: { name: true } } } } } }) : [],
    db.sponsor.findMany({ where: { eventId: ev.id }, orderBy: { cashAmount: "desc" } }),
    readJamTheme(actor, ev.id),
    resultsVisible(actor, ev.id),
    db.game.findMany({ where: { eventId: ev.id, publishedAt: { not: null } }, include: { finalVersion: true, team: { select: { name: true } }, awards: { include: { category: true } } } }),
    db.mediaPost.findMany({ where: { eventId: ev.id, visibility: "PUBLIC", status: "VISIBLE", fileId: { not: null } }, take: 8, orderBy: { createdAt: "desc" } }),
    db.application.groupBy({ by: ["status"], where: { eventId: ev.id }, _count: true }),
  ]);
  const teams = cfg.visibility.showParticipants && phase !== "APPLICATION" ? await db.team.findMany({ where: { eventId: ev.id }, include: { members: { include: { user: { select: { name: true } } } } }, orderBy: { name: "asc" } }) : [];
  const awards = showResults ? await db.award.findMany({ where: { category: { eventId: ev.id } }, include: { category: true, game: { include: { finalVersion: true, team: true } } }, orderBy: [{ categoryId: "asc" }, { rank: "asc" }] }) : [];
  const byRole = (r: string) => people.filter((p) => p.role === r);
  const milestones = [
    ["Başvuru", ev.applicationStart, ev.applicationEnd],
    ["Eğitim kampı", ev.trainingStart, ev.trainingEnd],
    ["Game Jam", ev.jamStart, ev.jamEnd],
    ["Sonuçlar / Demo Day", ev.resultsAt, ev.resultsAt],
  ] as const;
  const now = new Date();
  const countdown = [[ev.applicationEnd, "Başvuruların kapanmasına"], [ev.themeRevealAt, "Temanın açıklanmasına"], [ev.jamEnd, "Teslim son tarihine"], [ev.resultsAt, "Sonuçlara"]].find(([d]) => (d as Date) > now) as [Date, string] | undefined;
  const confirmed = stats.find((s) => s.status === "CONFIRMED")?._count ?? 0;
  const layout = theme?.layout ?? "HERO_LEFT";

  return (
    <div style={themeStyle(theme)} className="space-y-10 font-sans">
      {(ev.status === "DRAFT" || sp.tema) && <div className="rounded-none border border-warn/40 bg-warn/10 p-3 text-sm text-warn">Yayın ön izlemesi – bu sayfa yalnızca organizatörlere görünür{sp.tema ? ` (tema v${theme?.version})` : ""}.</div>}
      {ev.status === "ARCHIVED" && <div className="rounded-none border border-line p-3 text-sm text-muted">📦 Arşiv sayfası – bu etkinlik tamamlandı. Görsel tema etkinlik dönemindeki haliyle korunur.</div>}

      <section className={cx("relative overflow-hidden rounded-none border border-line p-8 md:p-12 ring-brand", layout === "CENTERED" && "text-center")} style={theme?.bgColor && /^#[0-9a-fA-F]{6}$/.test(theme.bgColor) ? { background: `linear-gradient(135deg, ${theme.bgColor}, transparent)` } : undefined}>
        {theme?.coverFileId && <img src={fileUrl(theme.coverFileId)!} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-25" />}
        <div className={cx("grid items-center gap-8", layout === "SPLIT" ? "md:grid-cols-2" : layout === "HERO_LEFT" ? "md:grid-cols-[1.4fr_1fr]" : "")}>
          <div className={cx(layout === "CENTERED" && "mx-auto max-w-3xl")}>
            {theme?.logoFileId && <img src={fileUrl(theme.logoFileId)!} alt={`${ev.name} logosu`} className={cx("mb-4 h-16 w-auto", layout === "CENTERED" && "mx-auto")} />}
            <div className="flex flex-wrap items-center gap-2" style={{ justifyContent: layout === "CENTERED" ? "center" : undefined }}><Badge tone="brand">{PHASE_LABEL[phase]}</Badge><span className="font-mono text-xs text-muted">{ev.year}</span></div>
            <h1 className="mt-3 text-4xl font-bold tracking-tight md:text-5xl">{ev.name}</h1>
            <p className="mt-4 whitespace-pre-line text-muted">{ev.description}</p>
            <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted" style={{ justifyContent: layout === "CENTERED" ? "center" : undefined }}>
              <span className="flex items-center gap-1.5"><MapPin className="size-4" />{ev.location}</span>
              <span>👩‍💻 {ev.programmerQuota} yazılımcı · 🎨 {ev.designerQuota} tasarımcı</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-3" style={{ justifyContent: layout === "CENTERED" ? "center" : undefined }}>
              {phase === "APPLICATION" && <ButtonLink href={`/basvuru/${ev.slug}`}>Başvur <ArrowRight className="size-4" /></ButtonLink>}
              <ButtonLink href={`/duvar/${ev.slug}`} variant="secondary">Canlı duvar</ButtonLink>
            </div>
          </div>
          {countdown && cfg.visibility.showCountdown && ev.status !== "ARCHIVED" && <div className={cx(layout === "CENTERED" && "mx-auto")}><Countdown to={countdown[0].toISOString()} label={countdown[1]} /></div>}
        </div>
      </section>

      <section aria-label="Takvim" className="grid gap-3 md:grid-cols-4">
        {milestones.map(([label, a, b]) => {
          const done = now > b;
          const live = now >= a && now <= b;
          return (
            <div key={label} className={cx("glass rounded-none p-4", live && "ring-brand")}>
              <div className="flex items-center justify-between text-xs text-muted"><span>{label}</span>{live ? <Badge tone="brand">Şimdi</Badge> : done ? <Badge tone="ok">Tamamlandı</Badge> : null}</div>
              <div className="mt-2 text-sm font-medium">{fmtDate(a)}{a.getTime() !== b.getTime() && ` – ${fmtDate(b)}`}</div>
            </div>
          );
        })}
      </section>

      <Card title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-brand" />Game Jam teması</span>}>
        {jam.revealed ? (
          <p className="text-3xl font-bold text-gradient">{jam.theme ?? "Henüz belirlenmedi"}</p>
        ) : (
          <div className="flex items-center gap-3 text-muted"><Lock className="size-5" /> Tema {fmtDateTime(jam.revealAt)} tarihinde otomatik açıklanacak.{"organizerPreview" in jam && jam.organizerPreview && <Badge tone="warn">Organizatör ön izleme: {jam.theme ?? "—"}</Badge>}</div>
        )}
      </Card>

      {awards.length > 0 && (
        <Card title={<span className="flex items-center gap-2"><Trophy className="size-4 text-brand" />Sonuçlar</span>}>
          <div className="grid gap-3 md:grid-cols-3">
            {awards.map((a) => (
              <Link key={a.id} href={`/oyunlar/${a.game.slug}`} className="rounded-none border border-line p-4 hover:border-brand">
                <div className="text-xs text-muted">{a.category.name}{a.category.kind === "JURY_RANK" && ` · ${a.rank}.`}</div>
                <div className="mt-1 font-semibold">{a.game.finalVersion?.title}</div>
                <div className="text-sm text-muted">{a.game.team.name}{a.category.prize && a.rank === 1 ? ` · ${a.category.prize}` : ""}</div>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {games.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">Oyunlar</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {games.map((g) => (
              <Link key={g.id} href={`/oyunlar/${g.slug}`} className="group glass overflow-hidden rounded-none">
                <div className="aspect-video bg-gradient-to-br from-brand/30 to-accent/20">{g.finalVersion?.coverFileId && <img src={fileUrl(g.finalVersion.coverFileId)!} alt="" className="size-full object-cover" loading="lazy" />}</div>
                <div className="p-4"><div className="font-semibold group-hover:text-brand">{g.finalVersion?.title}</div><div className="text-sm text-muted">{g.team.name} · {g.finalVersion?.genre}</div></div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {trainings.length > 0 && (
          <Card title="Eğitim programı">
            <ol className="space-y-3">
              {trainings.map((t) => (
                <li key={t.id} className="flex gap-3">
                  <div className="w-24 shrink-0 font-mono text-xs text-muted">{fmtDateTime(t.startsAt)}</div>
                  <div><div className="text-sm font-medium">{t.title}</div><div className="text-xs text-muted">{t.location} · {t.staff.map((s) => s.user.name).join(", ")}</div></div>
                </li>
              ))}
            </ol>
          </Card>
        )}
        <Card title="Ekip">
          {(["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY"] as const).map((r) =>
            byRole(r).length ? (
              <div key={r} className="mb-4 last:mb-0">
                <div className="mb-2 text-xs uppercase tracking-wider text-muted">{ROLE_LABEL[r]}</div>
                <div className="flex flex-wrap gap-2">{byRole(r).map((p) => <span key={p.user.id} className="rounded-full border border-line px-3 py-1 text-sm" title={p.user.bio ?? undefined}>{p.user.name}</span>)}</div>
              </div>
            ) : null,
          )}
        </Card>
      </div>

      {teams.length > 0 && (
        <Card title={`Takımlar (${teams.length}) · ${confirmed} katılımcı`}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {teams.map((t) => <div key={t.id} className="rounded-none border border-line p-3"><div className="font-medium">{t.name}</div><div className="mt-1 text-xs text-muted">{t.members.map((m) => m.user.name).join(" · ")}</div></div>)}
          </div>
        </Card>
      )}

      {sponsors.length > 0 && (
        <Card title="Sponsorlar">
          <div className="flex flex-wrap items-center gap-6">
            {sponsors.map((s) => {
              const inner = s.logoFileId ? <img src={fileUrl(s.logoFileId)!} alt={s.name} className="h-10 w-auto" /> : <span className="font-semibold">{s.name}</span>;
              return s.url ? <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="opacity-80 hover:opacity-100">{inner}</a> : <span key={s.id}>{inner}</span>;
            })}
          </div>
        </Card>
      )}

      {posts.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">Fotoğraflar</h2><Link href={`/duvar/${ev.slug}`} className="text-sm text-brand">Tümü →</Link></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{posts.map((p) => <img key={p.id} src={fileUrl(p.fileId)!} alt={p.caption || "Etkinlik fotoğrafı"} loading="lazy" className="aspect-square w-full rounded-none object-cover" />)}</div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {faq.length > 0 && (
          <Card title="Sıkça sorulan sorular">
            <div className="divide-y divide-line">{faq.map((f, i) => <details key={i} className="py-3"><summary className="cursor-pointer text-sm font-medium">{f.q}</summary><p className="mt-2 whitespace-pre-line text-sm text-muted">{f.a}</p></details>)}</div>
          </Card>
        )}
        <Card title="Kurallar ve iletişim">
          {ev.rules && <p className="mb-4 whitespace-pre-line text-sm text-muted">{ev.rules}</p>}
          <a href={`mailto:${ev.contactEmail}`} className="flex items-center gap-2 text-sm text-brand"><Mail className="size-4" />{ev.contactEmail}</a>
        </Card>
      </div>
    </div>
  );
}
