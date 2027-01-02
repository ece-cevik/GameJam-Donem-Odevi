import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/server/db";
import { verifyPlayToken } from "@/server/services/games";
import { gameKey } from "@/server/storage";
import { getObject } from "@/server/object-store";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".m4a": "audio/mp4",
  ".mp4": "video/mp4", ".webm": "video/webm", ".wasm": "application/wasm", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff",
  ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".txt": "text/plain",
};

/**
 * HTML5 oyun dosyaları — İZOLE sunum:
 *  - "Content-Security-Policy: sandbox allow-scripts" → doğrudan açılsa bile opak kökende çalışır,
 *    ana sitenin çerezlerine/localStorage'ına/API'sine erişemez (allow-same-origin verilmez)
 *  - connect-src 'none' → oyun dışarıya veri gönderemez; form-action/top-navigation yok
 *  - Dosyalar sunucuda ÇALIŞTIRILMAZ, yalnızca statik olarak okunur; path traversal engellenir
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ versionId: string; path: string[] }> }) {
  const { versionId, path: parts } = await params;
  // Yetki çerezle değil, oyun sayfası tarafından üretilen kısa ömürlü imzalı jetonla verilir:
  // sandbox içindeki oyun çerez taşıyamaz, bu sayede yayınlanmamış oyunlar da jüriye güvenle açılır.
  const id = verifyPlayToken(versionId);
  if (!id) return new NextResponse("Not found", { status: 404 });
  const v = await db.gameVersion.findUnique({ where: { id } });
  if (!v || !v.gameFileId || !v.html5Entry) return new NextResponse("Not found", { status: 404 });
  const rel = parts.map((p) => decodeURIComponent(p)).join("/");
  // yol normalize edilir; kök dışına çıkan ya da gizli parçalar içeren yollar reddedilir
  const norm = path.posix.normalize(rel);
  if (!norm || norm.startsWith("..") || norm.startsWith("/") || norm.includes("\\") || norm.split("/").some((s) => s === ".." || s === "")) return new NextResponse("Not found", { status: 404 });
  const type = MIME[path.posix.extname(norm).toLowerCase()];
  if (!type) return new NextResponse("Not found", { status: 404 });
  let body: Buffer | null;
  try {
    body = await getObject(gameKey(v.gameFileId, norm));
  } catch {
    body = null;
  }
  if (!body) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "sandbox allow-scripts allow-pointer-lock; default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'self'; base-uri 'none'",
      // Opak kökenli (sandbox) oyunun kendi dosyalarını fetch edebilmesi için; çerez kullanılmadığı için güvenli
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, max-age=300",
    },
  });
}
