import { describe, expect, it } from "vitest";
import { toCsv, toPdf, toXlsx } from "@/server/export";

const table = { headers: ["Ad", "Not"], rows: [["Çağrı Şık", "=HYPERLINK(\"http://kotu\")"], ["Ödül", 42], ["Tarih", new Date("2026-01-01T00:00:00Z")], ["Boş", null]] };

describe("Dışa aktarma", () => {
  it("CSV formül enjeksiyonunu etkisizleştirir", () => {
    const csv = toCsv(table);
    expect(csv).toContain(`"'=HYPERLINK(""http://kotu"")"`);
    expect(csv).not.toMatch(/(^|,)=HYPERLINK/m);
  });
  it("Excel dosyası üretir", async () => {
    const buf = await toXlsx(table);
    expect(Buffer.from(buf).subarray(0, 2).toString()).toBe("PK");
  });
  it("Türkçe karakterli PDF üretir ve uzun tabloyu sayfalara böler", async () => {
    const long = { headers: table.headers, rows: Array.from({ length: 120 }, (_, i) => [`Satır ${i} ğüşıöç`, i]) };
    const bytes = await toPdf(long, "rapor");
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    const { PDFDocument } = await import("pdf-lib");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });
});
