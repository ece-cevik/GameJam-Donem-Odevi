import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { getActor } from "@/server/auth/session";
import { hasEventRole } from "@/server/auth/authz";
import { renderCertificatePdf } from "@/server/services/certificates";

/** Belge PDF: yalnızca belge sahibi veya etkinlik organizatörü indirebilir */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  const c = /^[a-z0-9]{10,40}$/.test(id) ? await db.certificate.findUnique({ where: { id } }) : null;
  if (!actor || !c || (c.userId !== actor.id && !(await hasEventRole(actor, c.eventId, ["ORGANIZER"])))) return new NextResponse("Not found", { status: 404 });
  const pdf = await renderCertificatePdf(c.id);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${c.serial}.pdf"`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
  });
}
