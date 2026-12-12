import "server-only";
import { db, type Tx } from "./db";
import type { Prisma } from "@/generated/prisma/client";

/** Kritik işlemler için denetim kaydı. meta içine parola/token gibi gizli veri KONMAZ. */
export async function audit(
  entry: { actorId: string | null; action: string; entityType: string; entityId?: string; eventId?: string; meta?: Prisma.InputJsonValue },
  tx: Tx | typeof db = db,
) {
  await tx.auditLog.create({ data: entry });
}
