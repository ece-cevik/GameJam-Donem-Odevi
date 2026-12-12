import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET tanımlı değil");
  return s;
}
export const hmac = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");
export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
/** IP adresleri loglarda/DB'de ham tutulmaz (kişisel veri) */
export const hashIp = (ip: string) => hmac("ip:" + ip).slice(0, 24);
