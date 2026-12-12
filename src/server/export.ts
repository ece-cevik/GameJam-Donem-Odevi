import "server-only";
import writeXlsxFile from "write-excel-file/node";

export type Table = { headers: string[]; rows: (string | number | Date | null)[][] };

/** CSV/Formula injection koruması: =,+,-,@,TAB,CR ile başlayan hücreler kaçışlanır */
const neutralize = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv(t: Table) {
  const cell = (v: unknown) => {
    const s = v instanceof Date ? v.toISOString() : v == null ? "" : neutralize(String(v));
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [t.headers, ...t.rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export async function toXlsx(t: Table) {
  const data = [
    t.headers.map((h) => ({ value: h, fontWeight: "bold" as const })),
    ...t.rows.map((r) => r.map((v) => (typeof v === "string" ? neutralize(v) : v instanceof Date ? { value: v, type: Date, format: "dd.mm.yyyy hh:mm" } : v))),
  ];
  return writeXlsxFile(data as never, { columns: t.headers.map(() => ({ width: 22 })), dateFormat: "dd.mm.yyyy hh:mm" } as never).toBuffer();
}

/** Tabloyu yatay A4 PDF olarak üretir (Türkçe karakterler için gömülü DejaVu yazı tipi). */
export async function toPdf(t: Table, title: string) {
  const [{ PDFDocument, rgb }, { default: fontkit }, { readFile }, path] = await Promise.all([
    import("pdf-lib"),
    import("@pdf-lib/fontkit"),
    import("node:fs/promises"),
    import("node:path"),
  ]);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "node_modules", "dejavu-fonts-ttf", "ttf");
  const font = await pdf.embedFont(await readFile(path.join(dir, "DejaVuSans.ttf")), { subset: true });
  const bold = await pdf.embedFont(await readFile(path.join(dir, "DejaVuSans-Bold.ttf")), { subset: true });
  const W = 842, H = 595, M = 32, size = 7.5, lh = 12;
  const colW = (W - 2 * M) / Math.max(1, t.headers.length);
  const fmt = (v: unknown) => (v instanceof Date ? v.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" }) : v == null ? "" : String(v));
  const clip = (s: string, f: typeof font) => {
    const clean = s.replace(/[\r\n\t]+/g, " ");
    if (f.widthOfTextAtSize(clean, size) <= colW - 4) return clean;
    let out = clean;
    while (out.length > 1 && f.widthOfTextAtSize(out + "…", size) > colW - 4) out = out.slice(0, -1);
    return out + "…";
  };
  let page = pdf.addPage([W, H]);
  let y = H - M;
  let pageNo = 1;
  const header = () => {
    page.drawText(title, { x: M, y: y - 4, size: 13, font: bold });
    page.drawText(`Sayfa ${pageNo} · ${new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}`, { x: W - M - 160, y: y - 4, size: 7, font, color: rgb(0.4, 0.4, 0.4) });
    y -= 26;
    page.drawRectangle({ x: M, y: y - 3, width: W - 2 * M, height: lh, color: rgb(0.93, 0.93, 0.96) });
    t.headers.forEach((h, i) => page.drawText(clip(h, bold), { x: M + i * colW + 2, y, size, font: bold }));
    y -= lh;
  };
  header();
  for (const r of t.rows) {
    if (y < M) {
      page = pdf.addPage([W, H]);
      y = H - M;
      pageNo++;
      header();
    }
    r.forEach((v, i) => page.drawText(clip(fmt(v), font), { x: M + i * colW + 2, y, size, font }));
    y -= lh;
  }
  return pdf.save();
}
