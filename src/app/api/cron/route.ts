import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runJobs } from "@/server/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vercel Cron: sürekli çalışan worker yerine zamanlanmış işleri tetikler (vercel.json).
 * Vercel, CRON_SECRET tanımlıysa isteğe "Authorization: Bearer <CRON_SECRET>" ekler; gizli anahtar yoksa uç nokta kapalıdır.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || secret.length < 16 || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    return new NextResponse("Not found", { status: 404 });
  }
  const results = await runJobs({ reminders: true });
  return NextResponse.json({ ok: true, results });
}
