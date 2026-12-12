import "server-only";
import { hash, verify } from "@node-rs/argon2";

// OWASP Password Storage Cheat Sheet: argon2id, m=19 MiB, t=2, p=1
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1, algorithm: 2 as const };

export const hashPassword = (pw: string) => hash(pw, OPTS);
export async function verifyPassword(hashStr: string, pw: string) {
  try {
    return await verify(hashStr, pw);
  } catch {
    return false;
  }
}
// Kullanıcı bulunamadığında da aynı süreyi harcamak için (kullanıcı adı keşfini zorlaştırır)
let dummy: string | null = null;
export async function burnTime(pw: string) {
  dummy ??= await hashPassword("dummy-password-for-timing");
  await verifyPassword(dummy, pw);
}
