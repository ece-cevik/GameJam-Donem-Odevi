import { loadPanel } from "@/server/panel";
import { db } from "@/server/db";
import { listPosts } from "@/server/services/media";
import { fileUrl } from "@/server/queries";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Badge, Card, Empty, PageHeader, inputCls } from "@/components/ui";
import { fmtDateTime } from "@/lib/phase";
import { albumAction, commentAction, deletePostAction, likeAction, moderateAction, postMediaAction, reportAction } from "@/app/actions/misc";

export default async function Media({ params, searchParams }: { params: Promise<{ eid: string }>; searchParams: Promise<{ album?: string }> }) {
  const { eid } = await params;
  const { album } = await searchParams;
  const { actor, isOrg, has, event } = await loadPanel(eid);
  const canPost = has("PARTICIPANT");
  const [posts, albums, members, teams] = await Promise.all([
    listPosts(actor, eid, { albumId: album }),
    db.album.findMany({ where: { eventId: eid } }),
    canPost ? db.eventRole.findMany({ where: { eventId: eid, revokedAt: null }, include: { user: { select: { id: true, name: true } } }, distinct: ["userId"] }) : [],
    canPost ? db.team.findMany({ where: { eventId: eid }, select: { id: true, name: true } }) : [],
  ]);
  const commenters = await db.user.findMany({ where: { id: { in: posts.flatMap((p) => p.comments.map((c) => c.authorId)) } }, select: { id: true, name: true } });
  const tagName = (t: { userId: string | null; teamId: string | null }) => t.userId ? members.find((m) => m.userId === t.userId)?.user.name : teams.find((x) => x.id === t.teamId)?.name;
  return (
    <div className="space-y-6">
      <PageHeader title="Medya ve sosyal paylaşım" subtitle="Herkese açık paylaşımlar etkinlik sayfasında ve canlı duvarda görünür; etkinliğe özel olanları yalnızca etkinlik üyeleri görür."
        actions={<a href={`/duvar/${event.slug}`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">Canlı duvar ↗</a>} />
      <div className="flex flex-wrap gap-2">
        <a href="?" className={`rounded-full px-3 py-1 text-sm ${!album ? "bg-brand text-white" : "glass"}`}>Tümü</a>
        {albums.map((a) => <a key={a.id} href={`?album=${a.id}`} className={`rounded-full px-3 py-1 text-sm ${album === a.id ? "bg-brand text-white" : "glass"}`}>{a.name}</a>)}
      </div>
      {canPost && (
        <Card title="Paylaş">
          <ActionForm action={postMediaAction} resetOnSuccess>
            <input type="hidden" name="eventId" value={eid} />
            <div className="grid gap-4 md:grid-cols-3">
              <Field name="file" label="Fotoğraf" type="file" accept="image/png,image/jpeg,image/webp" hint="Görseller otomatik optimize edilir, konum (EXIF) bilgisi silinir." />
              <Field name="videoUrl" label="veya video (YouTube/Vimeo)" type="url" />
              <Field name="visibility" label="Görünürlük" as="select" required defaultValue="EVENT" options={[{ value: "EVENT", label: "Etkinliğe özel" }, { value: "PUBLIC", label: "Herkese açık" }]} />
              <Field name="albumId" label="Albüm" as="select" options={albums.map((a) => ({ value: a.id, label: a.name }))} />
              <Field name="tagUser" label="Kişi etiketle" as="select" multiple options={members.map((m) => ({ value: m.userId, label: m.user.name }))} />
              <Field name="tagTeam" label="Takım etiketle" as="select" multiple options={teams.map((t) => ({ value: t.id, label: t.name }))} />
            </div>
            <Field name="caption" label="Açıklama" maxLength={1000} />
            <Submit>Paylaş</Submit>
          </ActionForm>
        </Card>
      )}
      {isOrg && <ActionForm action={albumAction} resetOnSuccess className="flex gap-2 space-y-0"><input type="hidden" name="eventId" value={eid} /><input name="name" required placeholder="Yeni albüm adı" aria-label="Albüm adı" className={`${inputCls} max-w-xs`} /><Submit variant="secondary">Albüm oluştur</Submit></ActionForm>}
      {!posts.length && <Empty title="Henüz paylaşım yok" />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {posts.map((p) => (
          <article key={p.id} className="glass overflow-hidden rounded-none">
            {p.fileId && <img src={fileUrl(p.fileId)!} alt={p.caption || "Paylaşım"} loading="lazy" className="aspect-[4/3] w-full object-cover" />}
            {p.videoUrl && <a href={p.videoUrl} target="_blank" rel="noopener noreferrer nofollow" className="block p-4 text-brand">▶ Videoyu izle</a>}
            <div className="space-y-2 p-4 text-sm">
              <div className="flex items-center justify-between"><b>{p.author.name}</b><span className="flex gap-1">{p.visibility === "PUBLIC" ? <Badge>Herkese açık</Badge> : <Badge>Etkinlik</Badge>}{p.status === "HIDDEN" && <Badge tone="danger">Gizlendi</Badge>}{isOrg && p._count.reports > 0 && <Badge tone="warn">{p._count.reports} bildirim</Badge>}</span></div>
              {p.caption && <p className="text-muted">{p.caption}</p>}
              {p.tags.length > 0 && <p className="text-xs text-brand">{p.tags.map((t) => `@${tagName(t) ?? "?"}`).join(" ")}</p>}
              <div className="flex items-center gap-3 text-xs text-muted">
                <ActionForm action={likeAction} className="space-y-0"><input type="hidden" name="postId" value={p.id} /><button className={Array.isArray(p.likes) && p.likes.length ? "text-danger" : ""}>❤ {p._count.likes}</button></ActionForm>
                <span>💬 {p._count.comments}</span><span>{fmtDateTime(p.createdAt)}</span>
              </div>
              <ul className="space-y-1">{p.comments.map((c) => <li key={c.id} className="text-xs"><b>{commenters.find((u) => u.id === c.authorId)?.name}</b> {c.body}</li>)}</ul>
              <ActionForm action={commentAction} resetOnSuccess className="flex gap-1 space-y-0"><input type="hidden" name="postId" value={p.id} /><input name="body" required placeholder="Yorum yaz" aria-label="Yorum" className={`${inputCls} h-8 py-0`} maxLength={500} /><Submit variant="secondary">Gönder</Submit></ActionForm>
              <div className="flex flex-wrap gap-2 pt-1">
                {p.authorId !== actor.id && <details><summary className="cursor-pointer text-xs text-muted">Uygunsuz içerik bildir</summary><ActionForm action={reportAction} className="mt-1 flex gap-1 space-y-0"><input type="hidden" name="postId" value={p.id} /><input name="reason" required placeholder="Neden?" aria-label="Neden" className={`${inputCls} h-8 py-0`} /><Submit variant="secondary">Bildir</Submit></ActionForm></details>}
                {isOrg && <ActionForm action={moderateAction} className="space-y-0"><input type="hidden" name="postId" value={p.id} /><input type="hidden" name="status" value={p.status === "HIDDEN" ? "VISIBLE" : "HIDDEN"} /><button className="text-xs text-warn">{p.status === "HIDDEN" ? "Göster" : "Gizle"}</button></ActionForm>}
                {(isOrg || p.authorId === actor.id) && <ActionForm action={deletePostAction} className="space-y-0"><input type="hidden" name="postId" value={p.id} /><ConfirmButton message="Paylaşım kalıcı olarak silinecek.">Sil</ConfirmButton></ActionForm>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
