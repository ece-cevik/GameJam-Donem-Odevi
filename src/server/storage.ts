import "server-only";
import { stat } from "node:fs/promises";
import path from "node:path";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import yauzl from "yauzl";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { AppError } from "./errors";
import { deleteGameFiles, deleteObject, getObject, putObject, storageRoot } from "./object-store";
import type { FileVisibility } from "@/generated/prisma/client";

/**
 * Dosya güvenliği:
 *  - İçerik (magic bytes) ile tür doğrulama; uzantı/Content-Type'a güvenilmez
 *  - Amaç bazlı izinli tür ve boyut sınırı, kullanıcı başına kota
 *  - Rastgele depolama adı (path traversal imkânsız), orijinal ad yalnızca temizlenmiş görüntü adı
 *  - Görseller sharp ile yeniden kodlanır (EXIF/konum siler, polyglot dosyaları etkisizleştirir)
 *  - PDF içinde JavaScript/Launch/EmbeddedFile eylemleri reddedilir
 *  - Özel (PRIVATE) ve genel (PUBLIC) dosyalar ayrı klasörlerde; public/ altında değil, yetki kontrollü rota ile sunulur
 */
export type Purpose =
  | "TRANSCRIPT"
  | "THEME_IMAGE"
  | "MATERIAL"
  | "GAME_COVER"
  | "GAME_SCREENSHOT"
  | "GAME_BUILD"
  | "MEDIA"
  | "SPONSOR_LOGO"
  | "TEAM_LOGO";

const IMG = ["image/png", "image/jpeg", "image/webp"];
const RULES: Record<Purpose, { mimes: string[]; maxMb: number; visibility: FileVisibility }> = {
  TRANSCRIPT: { mimes: ["application/pdf"], maxMb: 10, visibility: "PRIVATE" },
  THEME_IMAGE: { mimes: IMG, maxMb: 5, visibility: "PUBLIC" },
  SPONSOR_LOGO: { mimes: IMG, maxMb: 2, visibility: "PUBLIC" },
  TEAM_LOGO: { mimes: IMG, maxMb: 2, visibility: "PUBLIC" },
  GAME_COVER: { mimes: IMG, maxMb: 5, visibility: "PUBLIC" },
  GAME_SCREENSHOT: { mimes: IMG, maxMb: 5, visibility: "PUBLIC" },
  MEDIA: { mimes: IMG, maxMb: 10, visibility: "PUBLIC" },
  MATERIAL: { mimes: ["application/pdf", "application/zip", ...IMG], maxMb: 50, visibility: "PRIVATE" },
  GAME_BUILD: { mimes: ["application/zip"], maxMb: 100, visibility: "PRIVATE" },
};
const USER_QUOTA_MB = 500;

export { storageRoot };
const objectKey = (key: string) => {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(key)) throw new Error("invalid storage key");
  return `objects/${key}`;
};
/** Açılmış HTML5 oyun dosyasının depo anahtarı (göreli yol önceden doğrulanmış olmalı) */
export const gameKey = (fileId: string, rel: string) => {
  if (!/^[a-z0-9]{10,40}$/.test(fileId)) throw new Error("invalid id");
  return `games/${fileId}/${rel}`;
};

export function safeDisplayName(name: string) {
  const base = path.basename(name).normalize("NFC");
  return base.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/^\.+/, "").slice(0, 120) || "dosya";
}

const PDF_DANGEROUS = /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia|XFA)\b/;

async function inspectZip(buf: Buffer, requireIndex: boolean): Promise<{ entries: { name: string; size: number }[]; html5Entry: string | null }> {
  const MAX_ENTRIES = 2000;
  const MAX_TOTAL = 500 * 1024 * 1024;
  const ALLOWED = /\.(html|htm|js|mjs|css|json|png|jpe?g|gif|webp|svg|ico|mp3|ogg|wav|m4a|mp4|webm|wasm|data|bin|txt|ttf|otf|woff2?|glb|gltf|atlas|xml|map|md|pck|unityweb|br|gz)$/i;
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buf, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true }, (err, zip) => {
      if (err || !zip) return reject(new AppError("VALIDATION", "Geçersiz ZIP dosyası."));
      const entries: { name: string; size: number }[] = [];
      let total = 0;
      zip.on("entry", (e: yauzl.Entry) => {
        const name = e.fileName;
        const isDir = name.endsWith("/");
        const mode = (e.externalFileAttributes >>> 16) & 0o170000;
        if (name.includes("..") || name.startsWith("/") || name.includes("\\") || mode === 0o120000) {
          zip.close();
          return reject(new AppError("VALIDATION", "ZIP içinde güvensiz dosya yolu veya sembolik bağlantı var."));
        }
        if (!isDir) {
          if (!ALLOWED.test(name)) {
            zip.close();
            return reject(new AppError("VALIDATION", `ZIP içinde izin verilmeyen dosya türü: ${safeDisplayName(name)}`));
          }
          total += e.uncompressedSize;
          entries.push({ name, size: e.uncompressedSize });
          if (entries.length > MAX_ENTRIES || total > MAX_TOTAL || (e.compressedSize > 0 && e.uncompressedSize / e.compressedSize > 200)) {
            zip.close();
            return reject(new AppError("VALIDATION", "ZIP dosyası çok büyük veya şüpheli sıkıştırma oranına sahip."));
          }
        }
        zip.readEntry();
      });
      zip.on("end", () => {
        const idx = entries.map((e) => e.name).filter((n) => /(^|\/)index\.html?$/i.test(n)).sort((a, b) => a.length - b.length)[0] ?? null;
        if (requireIndex && !idx) return reject(new AppError("VALIDATION", "HTML5 oyunu için ZIP içinde index.html bulunmalı."));
        resolve({ entries, html5Entry: idx });
      });
      zip.on("error", () => reject(new AppError("VALIDATION", "ZIP okunamadı.")));
      zip.readEntry();
    });
  });
}

async function extractZip(buf: Buffer, fileId: string) {
  const files: { name: string; data: Buffer }[] = [];
  await new Promise<void>((resolve, reject) => {
    yauzl.fromBuffer(buf, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true }, (err, zip) => {
      if (err || !zip) return reject(err);
      zip.on("entry", (e: yauzl.Entry) => {
        const name = path.posix.normalize(e.fileName);
        if (name.startsWith("..") || name.startsWith("/") || name.includes("\\")) return reject(new Error("path traversal"));
        if (e.fileName.endsWith("/")) return zip.readEntry();
        zip.openReadStream(e, (er, stream) => {
          if (er || !stream) return reject(er);
          const chunks: Buffer[] = [];
          stream.on("data", (c: Buffer) => chunks.push(c));
          stream.on("end", () => {
            files.push({ name, data: Buffer.concat(chunks) });
            zip.readEntry();
          });
          stream.on("error", reject);
        });
      });
      zip.on("end", () => resolve());
      zip.readEntry();
    });
  });
  // küçük gruplar halinde paralel yükle
  for (let i = 0; i < files.length; i += 8) {
    await Promise.all(files.slice(i, i + 8).map((f) => putObject(gameKey(fileId, f.name), f.data)));
  }
}

export type SavedFile = { id: string; html5Entry?: string | null };

export async function saveUpload(
  file: File,
  opts: { purpose: Purpose; ownerId: string | null; eventId?: string; html5?: boolean; maxMbOverride?: number },
): Promise<SavedFile> {
  const rule = RULES[opts.purpose];
  const maxMb = Math.min(opts.maxMbOverride ?? rule.maxMb, rule.maxMb);
  if (!file || typeof file.arrayBuffer !== "function" || file.size === 0) throw new AppError("VALIDATION", "Dosya seçilmedi.");
  if (file.size > maxMb * 1024 * 1024) throw new AppError("VALIDATION", `Dosya en fazla ${maxMb} MB olabilir.`);

  if (opts.ownerId) {
    const used = await db.fileObject.aggregate({ where: { ownerId: opts.ownerId }, _sum: { size: true } });
    if ((used._sum.size ?? 0) + file.size > USER_QUOTA_MB * 1024 * 1024) throw new AppError("VALIDATION", "Depolama kotanız doldu.");
  }

  let buf: Buffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(buf);
  const mime = detected?.mime ?? "unknown";
  if (!rule.mimes.includes(mime)) {
    throw new AppError("VALIDATION", `İzin verilmeyen dosya türü. Kabul edilenler: ${rule.mimes.map((m) => m.split("/")[1]).join(", ")}`);
  }

  let html5Entry: string | null = null;
  let finalMime = mime;
  if (mime === "application/pdf") {
    if (PDF_DANGEROUS.test(buf.toString("latin1"))) throw new AppError("VALIDATION", "PDF içinde güvensiz içerik (betik/gömülü dosya) tespit edildi.");
  } else if (IMG.includes(mime)) {
    // Yeniden kodla: meta verileri sil, boyutu sınırla, webp'e dönüştür (görsel optimizasyonu)
    try {
      buf = await sharp(buf, { limitInputPixels: 40_000_000 }).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      finalMime = "image/webp";
    } catch {
      throw new AppError("VALIDATION", "Görsel dosyası bozuk veya okunamıyor.");
    }
  } else if (mime === "application/zip") {
    const info = await inspectZip(buf, !!opts.html5);
    html5Entry = info.html5Entry;
  }

  const storageKey = randomToken(24);
  await putObject(objectKey(storageKey), buf, finalMime);

  const rec = await db.fileObject.create({
    data: {
      ownerId: opts.ownerId,
      eventId: opts.eventId,
      purpose: opts.purpose,
      visibility: rule.visibility,
      storageKey,
      originalName: safeDisplayName(file.name),
      mime: finalMime,
      size: buf.length,
      sha256: sha256(buf),
    },
  });
  if (opts.html5 && html5Entry) await extractZip(buf, rec.id);
  return { id: rec.id, html5Entry };
}

export async function readStored(storageKey: string) {
  const b = await getObject(objectKey(storageKey));
  if (!b) throw new Error("not found");
  return b;
}

export async function deleteStored(id: string) {
  const f = await db.fileObject.findUnique({ where: { id } });
  if (!f) return;
  await deleteObject(objectKey(f.storageKey));
  await deleteGameFiles(f.id).catch(() => {});
  await db.fileObject.delete({ where: { id } });
}

export async function exists(p: string) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

export function getFileFromForm(fd: FormData, name: string): File | null {
  const v = fd.get(name);
  return v && typeof v === "object" && "arrayBuffer" in v && (v as File).size > 0 ? (v as File) : null;
}
