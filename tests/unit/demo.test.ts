import { afterEach, describe, expect, it } from "vitest";
import { assertNotDemo, DEMO_ACCOUNTS, isDemoActor } from "@/server/demo";

describe("Demo modu", () => {
  const prev = process.env.DEMO_MODE;
  afterEach(() => {
    process.env.DEMO_MODE = prev;
  });
  it("kapalıyken demo hesapları normal hesap gibidir", () => {
    process.env.DEMO_MODE = "";
    expect(isDemoActor({ email: DEMO_ACCOUNTS.organizator.email })).toBe(false);
    expect(() => assertNotDemo({ email: DEMO_ACCOUNTS.organizator.email })).not.toThrow();
  });
  it("açıkken demo hesapları salt okunurdur, diğer hesaplar etkilenmez", () => {
    process.env.DEMO_MODE = "1";
    for (const a of Object.values(DEMO_ACCOUNTS)) expect(() => assertNotDemo({ email: a.email })).toThrow(/Demo modunda/);
    expect(() => assertNotDemo({ email: "gercek.organizator@balikesir.edu.tr" })).not.toThrow();
    expect(isDemoActor(null)).toBe(false);
  });
});
