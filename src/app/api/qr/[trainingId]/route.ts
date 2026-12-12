import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getActor } from "@/server/auth/session";
import { issueQrToken } from "@/server/services/trainings";
import { AppError } from "@/server/errors";

export async function GET(_req: Request, { params }: { params: Promise<{ trainingId: string }> }) {
  const { trainingId } = await params;
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { token, exp, ttl } = await issueQrToken(actor, trainingId);
    const url = `${process.env.APP_URL}/yoklama?t=${encodeURIComponent(token)}`;
    const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return NextResponse.json({ svg, exp, ttl }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const status = e instanceof AppError && e.code === "FORBIDDEN" ? 403 : 404;
    return NextResponse.json({ error: "not allowed" }, { status });
  }
}
