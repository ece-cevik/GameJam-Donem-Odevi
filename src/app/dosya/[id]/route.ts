import { NextResponse, type NextRequest } from "next/server";
import { getActor } from "@/server/auth/session";
import { readStored } from "@/server/storage";
import { canReadFile } from "@/server/services/files";

/**
 * Yetki kontrollü dosya sunumu. Özel dosyalar (transkript, materyal, oyun yapısı) kaynak sahipliği
 * ve etkinlik rolüne göre kontrol edilir; erişim yoksa 404 (varlık bilgisi sızdırılmaz).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  const f = await canReadFile(await getActor(), id);
  if (!f) return new NextResponse("Not found", { status: 404 });

  const body = await readStored(f.storageKey);
  const isImage = f.mime.startsWith("image/");
  const download = !isImage || req.nextUrl.searchParams.has("indir");
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": f.mime,
      "Content-Length": String(body.length),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.originalName)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": f.visibility === "PUBLIC" && f.purpose !== "MEDIA" ? "public, max-age=86400, immutable" : "private, no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
