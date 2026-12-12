import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { forbidden, notFound, rule } from "../errors";
import { rateLimit } from "../rate-limit";
import { hasEventRole, requireOrganizer, type Principal } from "../auth/authz";
import { optionalUrl } from "@/lib/validation";

const MEMBER_ROLES = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"] as const;

export async function createPost(
  p: Principal,
  eventId: string,
  input: { caption: string; visibility: string; albumId?: string; videoUrl?: string; tagUserIds?: string[]; tagTeamIds?: string[] },
  fileId?: string,
) {
  if (!(await hasEventRole(p, eventId, ["ORGANIZER", "PARTICIPANT"]))) throw forbidden("Yalnızca katılımcılar ve organizatörler paylaşım yapabilir.");
  await rateLimit(`media:${p.id}`, 30, 3600);
  const d = z
    .object({
      caption: z.string().trim().max(1000),
      visibility: z.enum(["PUBLIC", "EVENT"]),
      albumId: z.string().optional(),
      videoUrl: optionalUrl.refine((u) => !u || /^https:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\//.test(u), "Yalnızca YouTube/Vimeo bağlantısı"),
      tagUserIds: z.array(z.string()).max(20).default([]),
      tagTeamIds: z.array(z.string()).max(10).default([]),
    })
    .parse(input);
  if (!fileId && !d.videoUrl) throw rule("Fotoğraf veya video bağlantısı ekleyin.");
  if (d.albumId) {
    const al = await db.album.findUnique({ where: { id: d.albumId } });
    if (!al || al.eventId !== eventId) throw notFound();
  }
  // Etiketlenen kişi/takım aynı etkinlikten olmalı (IDOR / bilgi sızıntısı önlemi)
  const validUsers = await db.eventRole.findMany({ where: { eventId, userId: { in: d.tagUserIds }, revokedAt: null }, select: { userId: true }, distinct: ["userId"] });
  const validTeams = await db.team.findMany({ where: { eventId, id: { in: d.tagTeamIds } }, select: { id: true } });
  return db.mediaPost.create({
    data: {
      eventId, authorId: p.id, caption: d.caption, visibility: d.visibility, albumId: d.albumId || null, fileId: fileId ?? null, videoUrl: d.videoUrl ?? null,
      tags: { create: [...validUsers.map((u) => ({ userId: u.userId })), ...validTeams.map((t) => ({ teamId: t.id }))] },
    },
  });
}

/** Görünürlük: herkese açık + VISIBLE; etkinliğe özel olanlar yalnızca etkinlik üyelerine. Organizatör gizlenenleri de görür. */
export async function listPosts(p: Principal | null, eventId: string, opts: { albumId?: string; take?: number; cursor?: string } = {}) {
  const member = p ? await hasEventRole(p, eventId, [...MEMBER_ROLES]) : false;
  const isOrg = p ? await hasEventRole(p, eventId, ["ORGANIZER"]) : false;
  return db.mediaPost.findMany({
    where: {
      eventId,
      ...(opts.albumId ? { albumId: opts.albumId } : {}),
      ...(isOrg ? {} : { status: "VISIBLE" }),
      ...(member ? {} : { visibility: "PUBLIC" }),
    },
    include: {
      author: { select: { name: true } },
      _count: { select: { likes: true, comments: true, reports: { where: { resolvedAt: null } } } },
      likes: p ? { where: { userId: p.id } } : false,
      comments: { orderBy: { createdAt: "asc" }, take: 20 },
      tags: true,
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(opts.take ?? 30, 60),
    ...(opts.cursor ? { skip: 1, cursor: { id: opts.cursor } } : {}),
  });
}

async function viewablePost(p: Principal, postId: string) {
  const post = await db.mediaPost.findUnique({ where: { id: postId } });
  if (!post) throw notFound();
  const member = await hasEventRole(p, post.eventId, [...MEMBER_ROLES]);
  if ((post.visibility === "EVENT" && !member) || (post.status === "HIDDEN" && !(await hasEventRole(p, post.eventId, ["ORGANIZER"])))) throw notFound();
  return post;
}

export async function toggleLike(p: Principal, postId: string) {
  await viewablePost(p, postId);
  const existing = await db.mediaLike.findUnique({ where: { postId_userId: { postId, userId: p.id } } });
  if (existing) await db.mediaLike.delete({ where: { postId_userId: { postId, userId: p.id } } });
  else await db.mediaLike.create({ data: { postId, userId: p.id } }).catch(() => {});
}

export async function addComment(p: Principal, postId: string, body: string) {
  const post = await viewablePost(p, postId);
  if (!(await hasEventRole(p, post.eventId, [...MEMBER_ROLES]))) throw forbidden();
  await rateLimit(`comment:${p.id}`, 60, 3600);
  await db.mediaComment.create({ data: { postId, authorId: p.id, body: z.string().trim().min(1).max(500).parse(body) } });
}

export async function reportPost(p: Principal, postId: string, reason: string) {
  await viewablePost(p, postId);
  await db.mediaReport.upsert({
    where: { postId_reporterId: { postId, reporterId: p.id } },
    create: { postId, reporterId: p.id, reason: z.string().trim().min(3).max(300).parse(reason) },
    update: {},
  });
  // 3+ açık bildirimde içerik otomatik gizlenir, organizatör inceler
  const open = await db.mediaReport.count({ where: { postId, resolvedAt: null } });
  if (open >= 3) await db.mediaPost.update({ where: { id: postId }, data: { status: "HIDDEN" } });
}

export async function moderatePost(p: Principal, postId: string, status: "VISIBLE" | "HIDDEN") {
  const post = await db.mediaPost.findUnique({ where: { id: postId } });
  if (!post) throw notFound();
  await requireOrganizer(p, post.eventId);
  await db.$transaction([
    db.mediaPost.update({ where: { id: postId }, data: { status } }),
    db.mediaReport.updateMany({ where: { postId, resolvedAt: null }, data: { resolvedAt: new Date() } }),
  ]);
  await audit({ actorId: p.id, action: `media.${status.toLowerCase()}`, entityType: "MediaPost", entityId: postId, eventId: post.eventId });
}

export async function deletePost(p: Principal, postId: string) {
  const post = await db.mediaPost.findUnique({ where: { id: postId } });
  if (!post) throw notFound();
  if (post.authorId !== p.id) await requireOrganizer(p, post.eventId);
  await db.mediaPost.delete({ where: { id: postId } });
}

export async function createAlbum(p: Principal, eventId: string, name: string) {
  await requireOrganizer(p, eventId);
  await db.album.create({ data: { eventId, name: z.string().trim().min(2).max(80).parse(name) } });
}
