import { NextResponse, type NextRequest } from "next/server";
import { getActor } from "@/server/auth/session";
import { exportTable } from "@/server/services/stats";
import { toCsv, toPdf, toXlsx } from "@/server/export";
import { audit } from "@/server/audit";

const KINDS = ["applications", "payouts", "attendance", "budget", "results"];

/** Excel/CSV dışa aktarma – yalnızca etkinlik organizatörü; her dışa aktarma denetim kaydına yazılır (kişisel veri içerir) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ eventId: string; kind: string }> }) {
  const { eventId, kind } = await params;
  const actor = await getActor();
  if (!actor || !KINDS.includes(kind) || !/^[a-z0-9]{10,40}$/.test(eventId)) return new NextResponse("Not found", { status: 404 });
  try {
    const { name, table } = await exportTable(actor, eventId, kind);
    await audit({ actorId: actor.id, action: "export", entityType: "Event", entityId: eventId, eventId, meta: { kind } });
    const format = req.nextUrl.searchParams.get("format");
    const [body, type, ext] =
      format === "xlsx"
        ? [new Uint8Array(await toXlsx(table)), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"]
        : format === "pdf"
          ? [new Uint8Array(await toPdf(table, name)), "application/pdf", "pdf"]
          : [toCsv(table), "text/csv; charset=utf-8", "csv"];
    return new NextResponse(body, {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename="${name}.${ext}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
