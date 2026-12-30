import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/server/db";
import { getActor } from "@/server/auth/session";
import { canAccessGameVersion, playToken } from "@/server/services/games";
import { fileUrl } from "@/server/queries";
import { Badge, Card } from "@/components/ui";
import { themeStyle } from "@/components/event-theme";
import { ActionForm, Submit } from "@/components/form";
import { voteAction } from "@/app/actions/jam";
import { fmtDateTime } from "@/lib/phase";

const ytEmbed = (u: string) => {
  const m = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/.exec(u);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
};

export default async function GamePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string }> }) {
  const { slug } = await params;
  const { v } = await searchParams;
  const actor = await getActor();
  const game = await db.game.findUnique({ where: { slug }, include: { event: { include: { activeTheme: true } }, team: { include: { members: { include: { user: { select: { id: true, name: true } } } } } }, awards: { include: { category: true } }, _count: { select: { votes: true } } } });
  if (!game) notFound();
  const versionId = v ?? game.finalVersionId;
  const version = versionId ? await canAccessGameVersion(actor, versionId) : null;
  if (!version || version.gameId !== game.id) notFound();
  const roles = (version.memberRoles ?? {}) as Record<string, string>;
  const now = new Date();
  const votingOpen = game.publishedAt && now > game.event.jamEnd && now < (game.event.votingEnd ?? game.event.resultsAt);
  const myVote = actor ? await db.publicVote.findUnique({ where: { eventId_userId: { eventId: game.eventId, userId: actor.id } } }) : null;
  const embed = version.videoUrl ? ytEmbed(version.videoUrl) : null;

  return (
    <div style={themeStyle(game.event.activeTheme)} className="space-y-6 font-sans">
      {!game.publishedAt && <div className="rounded-none border border-warn/40 bg-warn/10 p-3 text-sm text-warn">Bu oyun henüz yayınlanmadı – yalnızca takım, jüri ve organizatörler görebilir.</div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href={`/etkinlik/${game.event.slug}`} className="text-sm text-brand">← {game.event.name}</Link>
          <h1 className="mt-2 text-4xl font-bold tracking-tight">{version.title}</h1>
          <p className="mt-1 text-muted">{game.team.name} · {version.genre} · {version.engine} · v{version.versionNo}</p>
          <div className="mt-2 flex flex-wrap gap-2">{game.awards.map((a) => <Badge key={a.id} tone="brand">🏆 {a.category.name}{a.category.kind === "JURY_RANK" ? ` ${a.rank}.` : ""}</Badge>)}</div>
        </div>
        {votingOpen && actor && (
          myVote ? <Badge tone="ok">{myVote.gameId === game.id ? "Bu oyuna oy verdiniz" : "Bu etkinlikte oyunuzu kullandınız"}</Badge> : (
            <ActionForm action={voteAction} className="space-y-2"><input type="hidden" name="gameId" value={game.id} /><Submit>❤️ Halkın favorisi oyu ver</Submit></ActionForm>
          )
        )}
        {votingOpen && !actor && <Link href={`/giris?next=/oyunlar/${game.slug}`} className="text-sm text-brand">Oy vermek için giriş yapın</Link>}
      </div>

      {version.html5Entry && version.gameFileId ? (
        <div className="overflow-hidden rounded-none border border-line bg-black">
          {/* İzolasyon: sandbox (allow-same-origin YOK) → oyun opak kökende çalışır; oturum çerezlerine, API'ye ve ana sayfaya erişemez. Sunucu ayrıca CSP sandbox başlığı gönderir. */}
          <iframe
            src={`/oyna/${playToken(version.id)}/${version.html5Entry.split("/").map(encodeURIComponent).join("/")}`}
            title={`${version.title} – tarayıcıda oyna`}
            sandbox="allow-scripts allow-pointer-lock"
            allow="fullscreen; gamepad"
            referrerPolicy="no-referrer"
            className="aspect-video w-full"
            loading="lazy"
          />
        </div>
      ) : version.coverFileId ? (
        <img src={fileUrl(version.coverFileId)!} alt="" className="aspect-video w-full rounded-none object-cover" />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card title="Oyun hakkında"><p className="whitespace-pre-line text-sm text-muted">{version.description}</p></Card>
          <Card title="Nasıl oynanır?"><p className="whitespace-pre-line text-sm text-muted">{version.instructions}</p></Card>
          {embed && <div className="overflow-hidden rounded-none border border-line"><iframe src={embed} title="Tanıtım videosu" className="aspect-video w-full" sandbox="allow-scripts allow-same-origin allow-presentation" allow="fullscreen" referrerPolicy="strict-origin-when-cross-origin" loading="lazy" /></div>}
          {version.screenshotIds.length > 0 && <div className="grid grid-cols-2 gap-3">{version.screenshotIds.map((id) => <img key={id} src={fileUrl(id)!} alt="Ekran görüntüsü" loading="lazy" className="rounded-none" />)}</div>}
        </div>
        <div className="space-y-6">
          <Card title="Takım">
            <ul className="space-y-2 text-sm">{game.team.members.map((m) => <li key={m.id} className="flex justify-between gap-2"><span>{m.user.name}</span><span className="text-muted">{roles[m.userId] ?? (m.category === "DESIGNER" ? "Tasarımcı" : "Yazılımcı")}</span></li>)}</ul>
          </Card>
          <Card title="Bağlantılar">
            <ul className="space-y-2 text-sm">
              {version.sourceUrl && <li><a className="text-brand" href={version.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">Kaynak kod ↗</a></li>}
              {version.downloadUrl && <li><a className="text-brand" href={version.downloadUrl} target="_blank" rel="noopener noreferrer nofollow">İndir ↗</a></li>}
              {version.gameFileId && <li><a className="text-brand" href={`/dosya/${version.gameFileId}?indir=1`}>Oyun dosyası (ZIP)</a></li>}
              <li className="text-muted">Teknolojiler: {version.technologies || "—"}</li>
              <li className="text-muted">Teslim: {fmtDateTime(version.createdAt)}</li>
              {game.publishedAt && <li className="text-muted">Halk oyu: {game._count.votes}</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
