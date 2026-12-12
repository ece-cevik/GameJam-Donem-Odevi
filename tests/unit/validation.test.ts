import { describe, expect, it } from "vitest";
import { applicationSchema, passwordSchema, phoneSchema } from "@/lib/validation";
import { eventConfigSchema, defaultEventConfig } from "@/lib/event-config";
import { toCsv } from "@/server/export";
import { fromLocalInput, toLocalInput } from "@/lib/phase";

describe("Girdi doğrulama", () => {
  const base = { fullName: "Ali Veli", studentNo: "202112345", phone: "0555 111 22 33", departmentId: "abc", classYear: "2", gpa: "3.2", category: "PROGRAMMER" };
  it("geçerli başvuru kabul edilir, telefon normalize edilir", () => {
    const r = applicationSchema.parse(base);
    expect(r.phone).toBe("05551112233");
  });
  it("GNO 0-4 dışında reddedilir", () => expect(applicationSchema.safeParse({ ...base, gpa: "4.5" }).success).toBe(false));
  it("https olmayan portfolyo reddedilir (javascript: URL vb.)", () => {
    expect(applicationSchema.safeParse({ ...base, portfolio: "javascript:alert(1)" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...base, portfolio: "http://x.com" }).success).toBe(false);
  });
  it("GitHub URL'si kullanıcı adına indirgenir, geçersiz ad reddedilir", () => {
    expect(applicationSchema.parse({ ...base, github: "https://github.com/octocat" }).github).toBe("octocat");
    expect(applicationSchema.safeParse({ ...base, github: "../../etc" }).success).toBe(false);
  });
  it("zayıf şifre reddedilir", () => {
    expect(passwordSchema.safeParse("kisa1").success).toBe(false);
    expect(passwordSchema.safeParse("sadeceharfler").success).toBe(false);
    expect(passwordSchema.safeParse("GucluSifre2026").success).toBe(true);
  });
  it("telefon biçimi", () => expect(phoneSchema.safeParse("12345").success).toBe(false));
});

describe("Yapılandırma", () => {
  it("varsayılan yapılandırma geçerli", () => expect(eventConfigSchema.safeParse(defaultEventConfig).success).toBe(true));
  it("yinelenen yaratıcı girdi anahtarı reddedilir", () => {
    const bad = { ...defaultEventConfig, creativeInputs: [{ key: "a", label: "A", type: "text" }, { key: "a", label: "B", type: "text" }] };
    expect(eventConfigSchema.safeParse(bad).success).toBe(false);
  });
});

describe("Dışa aktarma", () => {
  it("CSV formül enjeksiyonu etkisizleştirilir", () => {
    const csv = toCsv({ headers: ["a"], rows: [["=HYPERLINK(\"http://evil\")"], ["+1"], ["normal"]] });
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+1");
  });
});

describe("Saat dilimi", () => {
  it("datetime-local Türkiye saati olarak yorumlanır", () => {
    expect(new Date(fromLocalInput("2026-03-01T10:00")).toISOString()).toBe("2026-03-01T07:00:00.000Z");
    expect(toLocalInput(new Date("2026-03-01T07:00:00Z"))).toBe("2026-03-01T10:00");
  });
});
