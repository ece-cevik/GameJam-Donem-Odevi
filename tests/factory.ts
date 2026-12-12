import { db } from "@/server/db";
import { defaultEventConfig, type EventConfig } from "@/lib/event-config";
import { randomBytes } from "node:crypto";

/** Sentetik test verisi üreticileri */
const uid = () => randomBytes(4).toString("hex");
const H = 3600_000, D = 24 * H;

export async function makeUser(opts: { admin?: boolean; email?: string; name?: string } = {}) {
  return db.user.create({ data: { email: opts.email ?? `u${uid()}@ogr.balikesir.edu.tr`, name: opts.name ?? `Test ${uid()}`, emailVerifiedAt: new Date(), passwordHash: "x", isSystemAdmin: !!opts.admin } });
}
export const P = (u: { id: string; isSystemAdmin: boolean }) => ({ id: u.id, isSystemAdmin: u.isSystemAdmin });

export async function makeEvent(phase: "APPLICATION" | "TRAINING" | "JAM" | "AFTER" = "APPLICATION", cfg: Partial<EventConfig> = {}, quotas = { p: 16, d: 8 }) {
  const n = Date.now();
  const o = { APPLICATION: 0, TRAINING: -12, JAM: -20, AFTER: -30 }[phase] * D;
  const ev = await db.event.create({
    data: {
      slug: `t-${uid()}`, name: "Test Jam", year: 2026, description: "test event", location: "Test", contactEmail: "t@example.test", status: "PUBLISHED",
      applicationStart: new Date(n + o - D), applicationEnd: new Date(n + o + 5 * D), trainingStart: new Date(n + o + 7 * D), trainingEnd: new Date(n + o + 17 * D),
      creativeDeadline: new Date(n + o + 16 * D), themeRevealAt: new Date(n + o + 19 * D), jamStart: new Date(n + o + 19 * D), jamEnd: new Date(n + o + 21 * D), resultsAt: new Date(n + o + 23 * D),
      config: { ...defaultEventConfig, ...cfg }, programmerQuota: quotas.p, designerQuota: quotas.d, jamTheme: "Gizli Tema",
    },
  });
  return ev;
}
export async function grant(userId: string, eventId: string, role: "ORGANIZER" | "INSTRUCTOR" | "ASSISTANT" | "JURY" | "PARTICIPANT") {
  return db.eventRole.create({ data: { userId, eventId, role } });
}
let dept: string | null = null;
export async function department() {
  if (dept) return dept;
  const f = await db.faculty.upsert({ where: { name: "Test Fakültesi" }, create: { name: "Test Fakültesi" }, update: {} });
  const d = await db.department.upsert({ where: { facultyId_name: { facultyId: f.id, name: "Bilgisayar" } }, create: { facultyId: f.id, name: "Bilgisayar" }, update: {} });
  return (dept = d.id);
}
export async function makeFile(ownerId: string, purpose = "TRANSCRIPT") {
  return db.fileObject.create({ data: { ownerId, purpose, visibility: purpose === "TRANSCRIPT" ? "PRIVATE" : "PUBLIC", storageKey: randomBytes(24).toString("base64url"), originalName: "f.pdf", mime: "application/pdf", size: 10, sha256: "x" } });
}
export async function makeApplication(eventId: string, user: { id: string; email: string }, category: "PROGRAMMER" | "DESIGNER" = "PROGRAMMER", status: "SUBMITTED" | "CONFIRMED" | "REJECTED" = "SUBMITTED", studentNo?: string) {
  const f = await makeFile(user.id);
  return db.application.create({
    data: { eventId, userId: user.id, fullName: "Test Öğrenci", studentNo: studentNo ?? String(Math.floor(1e9 + Math.random() * 8e9)), phone: "05551112233", email: user.email, departmentId: await department(), classYear: 2, gpa: 3.1, category, transcriptFileId: f.id, status },
  });
}
export const pdfFile = (content = "%PDF-1.4\n%test\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") => new File([content], "transkript.pdf", { type: "application/pdf" });
