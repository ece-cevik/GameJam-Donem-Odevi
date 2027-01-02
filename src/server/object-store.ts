import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Nesne deposu: dosyaların nerede tutulacağını tek noktadan yönetir.
 *  - BLOB_READ_WRITE_TOKEN tanımlıysa Vercel Blob (ÖZEL erişim: URL ile açılamaz, yalnızca sunucu okur)
 *  - aksi halde yerel disk (STORAGE_DIR)
 * Anahtarlar her zaman sunucu tarafından üretilir ve burada yeniden doğrulanır (path traversal yok).
 */
const KEY_RE = /^(objects\/[A-Za-z0-9_-]{20,64}|games\/[a-z0-9]{10,40}\/[A-Za-z0-9._\-/ ]{1,300}|mail-dev\/[A-Za-z0-9._-]{1,120})$/;

export const isBlobStore = () => !!process.env.BLOB_READ_WRITE_TOKEN;
export const storageRoot = () => path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || "./storage");

function check(key: string) {
  if (!KEY_RE.test(key) || key.split("/").some((p) => p === ".." || p === "." || p === "")) throw new Error("invalid storage key");
  return key;
}
const diskPath = (key: string) => {
  const root = storageRoot();
  const abs = path.resolve(/*turbopackIgnore: true*/ root, check(key));
  if (!abs.startsWith(root + path.sep)) throw new Error("invalid storage key");
  return abs;
};

export async function putObject(key: string, body: Buffer | string, contentType = "application/octet-stream") {
  check(key);
  if (isBlobStore()) {
    const { put } = await import("@vercel/blob");
    await put(key, body, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType });
    return;
  }
  const abs = diskPath(key);
  await mkdir(/*turbopackIgnore: true*/ path.dirname(abs), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ abs, body, { mode: 0o640 });
}

export async function getObject(key: string): Promise<Buffer | null> {
  check(key);
  if (isBlobStore()) {
    const { get } = await import("@vercel/blob");
    const r = await get(key, { access: "private" }).catch(() => null);
    if (!r || r.statusCode !== 200) return null;
    return Buffer.from(await new Response(r.stream).arrayBuffer());
  }
  try {
    return await readFile(/*turbopackIgnore: true*/ diskPath(key));
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  check(key);
  if (isBlobStore()) {
    const { del } = await import("@vercel/blob");
    await del(key).catch(() => {});
    return;
  }
  await rm(/*turbopackIgnore: true*/ diskPath(key), { force: true });
}

/** Bir oyunun tüm açılmış dosyalarını siler (games/<id>/...) */
export async function deleteGameFiles(fileId: string) {
  if (!/^[a-z0-9]{10,40}$/.test(fileId)) throw new Error("invalid id");
  const prefix = `games/${fileId}/`;
  if (isBlobStore()) {
    const { list, del } = await import("@vercel/blob");
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, cursor, limit: 1000 });
      if (page.blobs.length) await del(page.blobs.map((b) => b.url));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return;
  }
  await rm(/*turbopackIgnore: true*/ path.join(storageRoot(), "games", fileId), { recursive: true, force: true });
}
