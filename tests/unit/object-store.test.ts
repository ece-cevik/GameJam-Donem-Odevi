import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Vercel Blob SDK'sı sahte bir bellek deposuyla değiştirilir
const mem = new Map<string, { body: Buffer; access: string }>();
vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (key: string, body: Buffer | string, o: { access: string; addRandomSuffix: boolean }) => {
    if (o.addRandomSuffix) throw new Error("beklenmeyen rastgele ek");
    mem.set(key, { body: Buffer.from(body), access: o.access });
    return { url: `https://x.private.blob/${key}`, pathname: key };
  }),
  get: vi.fn(async (key: string, o: { access: string }) => {
    const v = mem.get(key);
    if (!v || v.access !== o.access) return null;
    return { statusCode: 200, stream: new Response(new Uint8Array(v.body)).body, blob: {} };
  }),
  del: vi.fn(async (k: string | string[]) => {
    for (const x of [k].flat()) mem.delete(x.replace("https://x.private.blob/", ""));
  }),
  list: vi.fn(async ({ prefix }: { prefix: string }) => ({
    blobs: [...mem.keys()].filter((k) => k.startsWith(prefix)).map((k) => ({ url: `https://x.private.blob/${k}` })),
    hasMore: false,
  })),
}));

import { deleteGameFiles, getObject, putObject } from "@/server/object-store";

describe("Nesne deposu", () => {
  let dir = "";
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "gj-store-"));
    process.env.STORAGE_DIR = dir;
    mem.clear();
  });
  afterEach(async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    await rm(dir, { recursive: true, force: true });
  });

  it("diskte yazar, okur ve oyun klasörünü siler", async () => {
    await putObject("games/abcdefghij12/index.html", "<h1>ok</h1>");
    expect((await getObject("games/abcdefghij12/index.html"))?.toString()).toBe("<h1>ok</h1>");
    await deleteGameFiles("abcdefghij12");
    expect(await getObject("games/abcdefghij12/index.html")).toBeNull();
  });

  it("Vercel Blob'da dosyaları özel (private) erişimle saklar", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_x";
    await putObject("objects/AAAAAAAAAAAAAAAAAAAAAAAAAA", Buffer.from("gizli"));
    expect(mem.get("objects/AAAAAAAAAAAAAAAAAAAAAAAAAA")?.access).toBe("private");
    expect((await getObject("objects/AAAAAAAAAAAAAAAAAAAAAAAAAA"))?.toString()).toBe("gizli");
    await putObject("games/abcdefghij12/a/b.js", "1");
    await putObject("games/abcdefghij12/c.js", "2");
    await deleteGameFiles("abcdefghij12");
    expect(mem.size).toBe(1);
  });

  it("güvensiz anahtarları reddeder", async () => {
    for (const k of ["../etc/passwd", "objects/../x", "games/abcdefghij12/../../x", "games/abcdefghij12/", "baska/dosya"]) {
      await expect(putObject(k, "x")).rejects.toThrow("invalid storage key");
    }
  });
});
