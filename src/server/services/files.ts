import "server-only";
import { db } from "../db";
import { hasEventRole, type Principal } from "../auth/authz";
import { canViewTraining } from "./trainings";
import { canAccessGameVersion } from "./games";

/**
 * Dosya okuma yetkisi (IDOR/BOLA koruması). Özel dosyalar kaynak sahipliği ve etkinlik
 * rolüne göre kontrol edilir; yetkisizse çağıran 404 döner (varlık bilgisi sızdırılmaz).
 */
export async function canReadFile(actor: Principal | null, fileId: string) {
  const f = await db.fileObject.findUnique({ where: { id: fileId } });
  if (!f) return null;
  let allowed = false;
  if (f.purpose === "TRANSCRIPT") {
    if (actor) {
      const app = await db.application.findFirst({ where: { transcriptFileId: f.id } });
      allowed = !!app && (app.userId === actor.id || (await hasEventRole(actor, app.eventId, ["ORGANIZER"])));
    }
  } else if (f.purpose === "MATERIAL") {
    const m = await db.trainingMaterial.findFirst({ where: { fileId: f.id } });
    allowed = !!actor && !!m && !!(await canViewTraining(actor, m.trainingId));
  } else if (f.purpose === "GAME_BUILD") {
    const v = await db.gameVersion.findFirst({ where: { gameFileId: f.id }, orderBy: { versionNo: "desc" } });
    allowed = !!v && !!(await canAccessGameVersion(actor, v.id));
  } else if (f.purpose === "MEDIA") {
    const post = await db.mediaPost.findFirst({ where: { fileId: f.id } });
    if (post) {
      const member = actor ? await hasEventRole(actor, post.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"]) : false;
      const org = actor ? await hasEventRole(actor, post.eventId, ["ORGANIZER"]) : false;
      allowed = org || ((post.visibility === "PUBLIC" || member) && post.status === "VISIBLE");
    } else allowed = !!actor && f.ownerId === actor.id;
  } else {
    allowed = f.visibility === "PUBLIC";
  }
  return allowed ? f : null;
}
