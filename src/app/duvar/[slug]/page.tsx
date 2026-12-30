import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { getActor } from "@/server/auth/session";
import { listPosts } from "@/server/services/media";
import { fileUrl } from "@/server/queries";
import { AutoRefresh } from "@/components/client";
import { themeStyle } from "@/components/event-theme";

export const metadata = { title: "Canlı paylaşım duvarı" };
/** Büyük ekran için canlı paylaşım duvarı: 30 sn'de bir yenilenir */
export default async function Wall({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await db.event.findUnique({ where: { slug }, include: { activeTheme: true } });
  if (!ev || ev.status === "DRAFT") notFound();
  const posts = await listPosts(await getActor(), ev.id, { take: 40 });
  return (
    <div style={themeStyle(ev.activeTheme)} className="font-sans">
      <AutoRefresh seconds={30} />
      <h1 className="mb-6 text-4xl font-bold tracking-tight"><span className="text-gradient">#{ev.slug}</span> canlı duvar</h1>
      <div className="columns-1 gap-4 sm:columns-2 lg:columns-4">
        {posts.map((p) => (
          <figure key={p.id} className="glass mb-4 break-inside-avoid overflow-hidden rounded-none">
            {p.fileId && <img src={fileUrl(p.fileId)!} alt={p.caption || "Paylaşım"} loading="lazy" className="w-full" />}
            {p.videoUrl && <a href={p.videoUrl} className="block p-4 text-brand" target="_blank" rel="noopener noreferrer nofollow">▶ Video</a>}
            <figcaption className="p-3 text-sm"><b>{p.author.name}</b> <span className="text-muted">{p.caption}</span><div className="mt-1 text-xs text-muted">❤ {p._count.likes} · 💬 {p._count.comments}</div></figcaption>
          </figure>
        ))}
      </div>
      {!posts.length && <p className="text-muted">Henüz paylaşım yok.</p>}
    </div>
  );
}
