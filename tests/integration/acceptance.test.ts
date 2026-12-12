/**
 * PDF Bölüm 26 – Kritik kabul testleri (01–24). Gerçek PostgreSQL test veritabanı + sentetik veri.
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import { db } from "@/server/db";
import { makeApplication, makeEvent, makeFile, makeUser, grant, P, pdfFile, department } from "../factory";
import * as apps from "@/server/services/applications";
import * as auth from "@/server/services/auth";
import * as tr from "@/server/services/trainings";
import * as teams from "@/server/services/teams";
import * as games from "@/server/services/games";
import * as events from "@/server/services/events";
import * as certs from "@/server/services/certificates";
import { canReadFile } from "@/server/services/files";
import { processOutbox } from "@/server/mail/outbox";
import { saveUpload } from "@/server/storage";
import { requireOrganizer } from "@/server/auth/authz";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Headers() }));

let admin: Awaited<ReturnType<typeof makeUser>>;
beforeAll(async () => { admin = await makeUser({ admin: true }); await department(); });

const appForm = async (studentNo: string, category = "PROGRAMMER") => ({ fullName: "Test Öğrenci", studentNo, phone: "05551112233", departmentId: await department(), classYear: "2", gpa: "3.10", category });

describe("01–04 Başvuru ve kabul", () => {
  it("01 Mükerrer başvuru engellenir (aynı öğrenci no, farklı hesap)", async () => {
    const ev = await makeEvent();
    const u1 = await makeUser(), u2 = await makeUser();
    await apps.submitApplication(u1.id, ev.id, await appForm("201900001"), pdfFile(), {});
    await expect(apps.submitApplication(u2.id, ev.id, await appForm("201900001"), pdfFile(), {})).rejects.toThrow(/zaten başvuru|Mükerrer/);
    expect(await db.application.count({ where: { eventId: ev.id } })).toBe(1);
  });

  it("01b Üniversite dışı e-posta başvuramaz", async () => {
    const ev = await makeEvent();
    const u = await makeUser({ email: `x${Date.now()}@gmail.com` });
    await expect(apps.submitApplication(u.id, ev.id, await appForm("201900099"), pdfFile(), {})).rejects.toThrow(/BAÜN/);
  });

  it("02 Son kontenjan için iki eş zamanlı kabul kotayı aşmaz", async () => {
    const ev = await makeEvent("APPLICATION", {}, { p: 1, d: 1 });
    const org = await makeUser(); await grant(org.id, ev.id, "ORGANIZER");
    const a1 = await makeApplication(ev.id, await makeUser()), a2 = await makeApplication(ev.id, await makeUser());
    const r = await Promise.allSettled([apps.acceptApplication(P(org), a1.id), apps.acceptApplication(P(org), a2.id)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await db.application.count({ where: { eventId: ev.id, status: "INVITED" } })).toBe(1);
  });

  it("03 Önceki etkinlikte reddedilen öğrenci tanınır ve öncelik alır", async () => {
    const old = await makeEvent("AFTER"), ev = await makeEvent();
    const u = await makeUser();
    await makeApplication(old.id, u, "PROGRAMMER", "REJECTED", "201900003");
    const app = await apps.submitApplication(u.id, ev.id, await appForm("201900003"), pdfFile(), {});
    expect(app.priorRejected).toBe(true);
    const ranked = await apps.rankApplications(ev.id);
    expect(ranked.find((x) => x.id === app.id)!.bonus).toBeGreaterThan(0);
  });

  it("04 E-posta hatasında kabul kaydı korunur ve tekrar gönderilir", async () => {
    const ev = await makeEvent();
    const org = await makeUser(); await grant(org.id, ev.id, "ORGANIZER");
    const a = await makeApplication(ev.id, await makeUser());
    await apps.acceptApplication(P(org), a.id);
    const failing = async () => { throw new Error("SMTP down"); };
    await processOutbox(100, failing);
    expect((await db.application.findUnique({ where: { id: a.id } }))!.status).toBe("INVITED");
    const mail = await db.emailOutbox.findFirstOrThrow({ where: { relatedId: a.id } });
    expect(mail.status).toBe("PENDING");
    expect(mail.attempts).toBe(1);
    await db.emailOutbox.update({ where: { id: mail.id }, data: { nextAttemptAt: new Date(0) } });
    const sent: string[] = [];
    await processOutbox(100, async (m) => { sent.push(m.to); });
    expect((await db.emailOutbox.findUniqueOrThrow({ where: { id: mail.id } })).status).toBe("SENT");
  });
});

describe("05–09 Kimlik, erişim, yoklama", () => {
  it("05 Geçici kimlik bilgisi (aktivasyon bağlantısı) yeniden kullanılamaz", async () => {
    const u = await makeUser();
    const { token } = await auth.issueToken("ACTIVATION", u.email, u.id);
    await auth.activateAccount(token, "YeniSifre2026");
    await expect(auth.activateAccount(token, "BaskaSifre2026")).rejects.toThrow(/kullanılmış/);
  });

  it("05b Eş zamanlı tüketimde token yalnızca bir kez kullanılır", async () => {
    const u = await makeUser();
    const { token } = await auth.issueToken("PASSWORD_RESET", u.email, u.id);
    const r = await Promise.allSettled([auth.resetPassword(token, "YeniSifre2026"), auth.resetPassword(token, "YeniSifre2027")]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("06 Başkasının transkriptine erişim engellenir", async () => {
    const ev = await makeEvent();
    const owner = await makeUser(), other = await makeUser(), org = await makeUser(), otherOrg = await makeUser();
    await grant(org.id, ev.id, "ORGANIZER");
    const ev2 = await makeEvent(); await grant(otherOrg.id, ev2.id, "ORGANIZER");
    const a = await makeApplication(ev.id, owner);
    expect(await canReadFile(P(owner), a.transcriptFileId)).not.toBeNull();
    expect(await canReadFile(P(org), a.transcriptFileId)).not.toBeNull();
    expect(await canReadFile(P(other), a.transcriptFileId)).toBeNull();
    expect(await canReadFile(P(otherOrg), a.transcriptFileId)).toBeNull(); // başka etkinliğin organizatörü
    expect(await canReadFile(null, a.transcriptFileId)).toBeNull();
  });

  it("07 Yetkisiz etkinliğe erişim engellenir", async () => {
    const ev1 = await makeEvent(), ev2 = await makeEvent();
    const org = await makeUser(); await grant(org.id, ev1.id, "ORGANIZER");
    await expect(requireOrganizer(P(org), ev2.id)).rejects.toThrow(/yetkiniz/);
    await expect(events.setJamTheme(P(org), ev2.id, "Tema")).rejects.toThrow(/yetkiniz/);
    const app = await makeApplication(ev2.id, await makeUser());
    await expect(apps.acceptApplication(P(org), app.id)).rejects.toThrow(/yetkiniz/);
  });

  it("08 Süresi dolmuş QR reddedilir", async () => {
    const ev = await makeEvent("TRAINING");
    const org = await makeUser(), stu = await makeUser();
    await grant(org.id, ev.id, "ORGANIZER"); await grant(stu.id, ev.id, "PARTICIPANT");
    const t = await db.training.create({ data: { eventId: ev.id, title: "T", description: "", location: "L", startsAt: new Date(Date.now() - 600_000), endsAt: new Date(Date.now() + 3600_000) } });
    const { token } = await tr.issueQrToken(P(org), t.id, Date.now() - 120_000); // 60 sn TTL → süresi dolmuş
    await expect(tr.checkInWithQr(P(stu), token)).rejects.toThrow(/süresi dolmuş/);
    const forged = token.replace(/\.(\d{13})\./, `.${Date.now() + 999_999}.`);
    await expect(tr.checkInWithQr(P(stu), forged)).rejects.toThrow(/Geçersiz/);
  });

  it("09 Mükerrer yoklama reddedilir", async () => {
    const ev = await makeEvent("TRAINING");
    const org = await makeUser(), stu = await makeUser();
    await grant(org.id, ev.id, "ORGANIZER"); await grant(stu.id, ev.id, "PARTICIPANT");
    const t = await db.training.create({ data: { eventId: ev.id, title: "T", description: "", location: "L", startsAt: new Date(Date.now() - 600_000), endsAt: new Date(Date.now() + 3600_000) } });
    const { token } = await tr.issueQrToken(P(org), t.id);
    await tr.checkInWithQr(P(stu), token);
    await expect(tr.checkInWithQr(P(stu), token)).rejects.toThrow(/zaten/);
    expect(await db.attendance.count({ where: { trainingId: t.id } })).toBe(1);
  });
});

async function jamSetup(phase: "JAM" | "AFTER" = "JAM") {
  const ev = await makeEvent(phase);
  const org = await makeUser(); await grant(org.id, ev.id, "ORGANIZER");
  const members = [await makeUser(), await makeUser(), await makeUser()];
  const team = await db.team.create({ data: { eventId: ev.id, name: `T${Math.random()}` } });
  for (const [i, m] of members.entries()) { await grant(m.id, ev.id, "PARTICIPANT"); await db.teamMember.create({ data: { teamId: team.id, eventId: ev.id, userId: m.id, category: i === 2 ? "DESIGNER" : "PROGRAMMER" } }); }
  return { ev, org, members, team };
}
const gameInput = { title: "Oyun", description: "Bu bir test oyunudur, yeterince uzun açıklama.", genre: "Platform", engine: "Godot", instructions: "Zıpla ve kaç." };

describe("10–13 Takım ve yarışma", () => {
  it("10 Yetersiz tasarımcıda tutarsız takım üretilmez (servis)", async () => {
    const ev = await makeEvent("TRAINING");
    const org = await makeUser(); await grant(org.id, ev.id, "ORGANIZER");
    for (let i = 0; i < 16; i++) { const u = await makeUser(); await makeApplication(ev.id, u, "PROGRAMMER", "CONFIRMED"); await grant(u.id, ev.id, "PARTICIPANT"); }
    for (let i = 0; i < 5; i++) { const u = await makeUser(); await makeApplication(ev.id, u, "DESIGNER", "CONFIRMED"); await grant(u.id, ev.id, "PARTICIPANT"); }
    await expect(teams.previewTeams(P(org), ev.id)).rejects.toThrow(/Yetersiz tasarımcı/);
    expect(await db.team.count({ where: { eventId: ev.id } })).toBe(0);
  });

  it("11 Yarışma teması erken okunamaz", async () => {
    const ev = await makeEvent("TRAINING");
    const stu = await makeUser(); await grant(stu.id, ev.id, "PARTICIPANT");
    const org = await makeUser(); await grant(org.id, ev.id, "ORGANIZER");
    expect((await games.readJamTheme(P(stu), ev.id)).theme).toBeNull();
    expect((await games.readJamTheme(null, ev.id)).theme).toBeNull();
    expect((await games.readJamTheme(P(org), ev.id)).theme).toBe("Gizli Tema");
    expect((await games.readJamTheme(P(stu), ev.id, new Date(ev.themeRevealAt.getTime() + 1))).theme).toBe("Gizli Tema");
  });

  it("12 Ayrılan üyenin yetkileri güncellenir", async () => {
    const { ev, org, members, team } = await jamSetup();
    await teams.requireTeamAccess(P(members[0]!), team.id);
    await teams.removeParticipant(P(org), ev.id, members[0]!.id, "Kamptan ayrıldı");
    await expect(teams.requireTeamAccess(P(members[0]!), team.id)).rejects.toThrow(/yetkiniz/);
    await expect(games.submitGameVersion(P(members[0]!), team.id, gameInput, {})).rejects.toThrow(/yetkiniz/);
  });

  it("13 Süre sonrası teslim engellenir; uzatma sonrası kabul edilir", async () => {
    const { ev, org, members, team } = await jamSetup("AFTER");
    await db.event.update({ where: { id: ev.id }, data: { jamEnd: new Date(Date.now() - 10 * 60_000) } });
    await expect(games.submitGameVersion(P(members[0]!), team.id, gameInput, {})).rejects.toThrow(/süresi doldu/);
    await events.extendJam(P(org), ev.id, 30);
    const v = await games.submitGameVersion(P(members[0]!), team.id, gameInput, {});
    expect(v.versionNo).toBe(1);
  });
});

describe("14–18 Jüri ve hakediş", () => {
  async function judged() {
    const s = await jamSetup();
    const v = await games.submitGameVersion(P(s.members[0]!), s.team.id, gameInput, {});
    await games.finalizeVersion(P(s.members[0]!), v.id);
    await games.setJuryCriteria(P(s.org), s.ev.id, [{ name: "Eğlence", minScore: 1, maxScore: 10, weight: 60 }, { name: "Tema", minScore: 1, maxScore: 10, weight: 40 }]);
    const j1 = await makeUser(), j2 = await makeUser();
    await grant(j1.id, s.ev.id, "JURY"); await grant(j2.id, s.ev.id, "JURY");
    const crit = await db.juryCriterion.findMany({ where: { eventId: s.ev.id } });
    return { ...s, v, j1, j2, crit, gameId: v.gameId };
  }
  it("14 Başka jürinin puanı değiştirilemez; onaylı değerlendirme kilitlidir", async () => {
    const s = await judged();
    const sc = Object.fromEntries(s.crit.map((c) => [c.id, 8]));
    await games.saveEvaluation(P(s.j1), s.gameId, sc, "iyi", true);
    await games.saveEvaluation(P(s.j2), s.gameId, Object.fromEntries(s.crit.map((c) => [c.id, 3])), "", false);
    const e1 = await db.juryEvaluation.findUniqueOrThrow({ where: { gameId_juryId: { gameId: s.gameId, juryId: s.j1.id } } });
    expect((e1.scores as Record<string, number>)[s.crit[0]!.id]).toBe(8); // j2'nin kaydı j1'i etkilemez
    await expect(games.saveEvaluation(P(s.j1), s.gameId, Object.fromEntries(s.crit.map((c) => [c.id, 1])), "", true)).rejects.toThrow(/değiştirilemez/);
    const outsider = await makeUser();
    await expect(games.saveEvaluation(P(outsider), s.gameId, sc, "", true)).rejects.toThrow(/yetkiniz/);
  });
  it("15 Hatalı ağırlıklar ve aralık dışı puanlar reddedilir", async () => {
    const s = await judged();
    await expect(games.setJuryCriteria(P(s.org), s.ev.id, [{ name: "A", minScore: 1, maxScore: 10, weight: 50 }, { name: "B", minScore: 1, maxScore: 10, weight: 40 }])).rejects.toThrow(/100/);
    await expect(games.saveEvaluation(P(s.j1), s.gameId, Object.fromEntries(s.crit.map((c) => [c.id, 11])), "", true)).rejects.toThrow(/arasında/);
  });

  async function payoutSetup() {
    const ev = await makeEvent("TRAINING");
    const org = await makeUser(), ins = await makeUser(), ins2 = await makeUser();
    await grant(org.id, ev.id, "ORGANIZER"); await grant(ins.id, ev.id, "INSTRUCTOR"); await grant(ins2.id, ev.id, "INSTRUCTOR");
    await tr.setFeeRate(P(org), ev.id, { role: "INSTRUCTOR", hourlyRate: 1000 });
    const t = await db.training.create({ data: { eventId: ev.id, title: "T", description: "", location: "L", startsAt: new Date(Date.now() - 4 * 3600_000), endsAt: new Date(Date.now() - 3600_000) } });
    await db.trainingStaff.create({ data: { trainingId: t.id, userId: ins.id, role: "INSTRUCTOR" } });
    await tr.approveActualDuration(P(org), t.id, 120);
    return { ev, org, ins, ins2, t };
  }
  it("16 Onaylı hakediş tarife değişikliğinden etkilenmez", async () => {
    const s = await payoutSetup();
    await tr.setFeeRate(P(s.org), s.ev.id, { role: "INSTRUCTOR", hourlyRate: 5000 });
    const po = await db.payout.findFirstOrThrow({ where: { trainingId: s.t.id } });
    expect(Number(po.amount)).toBe(2000);
    expect(Number(po.hourlyRate)).toBe(1000);
  });
  it("17 Süre düzeltmesi denetlenir (kayıt + gerekçe zorunlu)", async () => {
    const s = await payoutSetup();
    const po = await db.payout.findFirstOrThrow({ where: { trainingId: s.t.id } });
    await expect(tr.adjustPayout(P(s.org), po.id, 90, "")).rejects.toThrow();
    await tr.adjustPayout(P(s.org), po.id, 90, "Eğitim erken bitti");
    const adj = await db.payoutAdjustment.findMany({ where: { payoutId: po.id } });
    expect(adj).toHaveLength(1);
    expect(adj[0]!.oldMinutes).toBe(120);
    expect(await db.auditLog.count({ where: { action: "payout.adjust", entityId: po.id } })).toBe(1);
    expect(Number((await db.payout.findUniqueOrThrow({ where: { id: po.id } })).amount)).toBe(1500);
  });
  it("18 Başka kişinin ücreti okunamaz", async () => {
    const s = await payoutSetup();
    const mine = await tr.listPayouts(P(s.ins2), s.ev.id);
    expect(mine).toHaveLength(0);
    await expect(tr.listPayouts(P(s.ins2), s.ev.id, s.ins.id)).rejects.toThrow(/yetkiniz/);
    const stu = await makeUser(); await grant(stu.id, s.ev.id, "PARTICIPANT");
    await expect(tr.listPayouts(P(stu), s.ev.id)).rejects.toThrow(/yetkiniz/);
  });
});

describe("19–24 Dosya, tema, dış servis, belge, izolasyon, oylama", () => {
  it("19 Zararlı / izinsiz dosya reddedilir", async () => {
    const u = await makeUser();
    const exe = new File([Buffer.from("4d5a90000300000004000000ffff0000", "hex")], "transkript.pdf", { type: "application/pdf" });
    await expect(saveUpload(exe, { purpose: "TRANSCRIPT", ownerId: u.id })).rejects.toThrow(/İzin verilmeyen/);
    const jsPdf = pdfFile("%PDF-1.4\n1 0 obj<</OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\n%%EOF");
    await expect(saveUpload(jsPdf, { purpose: "TRANSCRIPT", ownerId: u.id })).rejects.toThrow(/güvensiz/);
    const big = new File([new Uint8Array(11 * 1024 * 1024)], "a.pdf", { type: "application/pdf" });
    await expect(saveUpload(big, { purpose: "TRANSCRIPT", ownerId: u.id })).rejects.toThrow(/MB/);
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], "x.png", { type: "image/png" });
    await expect(saveUpload(svg, { purpose: "MEDIA", ownerId: u.id })).rejects.toThrow(/İzin verilmeyen/);
    const ok = await saveUpload(pdfFile(), { purpose: "TRANSCRIPT", ownerId: u.id });
    const rec = await db.fileObject.findUniqueOrThrow({ where: { id: ok.id } });
    expect(rec.visibility).toBe("PRIVATE");
    expect(rec.storageKey).not.toContain("transkript");
  });

  it("20 Yeni görsel tema eski temayı etkilemez", async () => {
    const ev = await makeEvent();
    const t1 = await events.createThemeVersion(P(admin), ev.id, { primaryColor: "#111111", accentColor: "#222222", bgColor: "#000000", fontFamily: "Inter", layout: "CENTERED" }, {});
    const t2 = await events.createThemeVersion(P(admin), ev.id, { primaryColor: "#ff0000", accentColor: "#00ff00", bgColor: "#0000ff", fontFamily: "Sora", layout: "SPLIT" }, {});
    const old = await db.eventTheme.findUniqueOrThrow({ where: { id: t1.id } });
    expect(old.primaryColor).toBe("#111111");
    expect(t2.version).toBe(t1.version + 1);
    await expect(events.createThemeVersion(P(admin), ev.id, { primaryColor: "red;}body{x", accentColor: "#000000", bgColor: "#000000", fontFamily: "Inter", layout: "CENTERED" }, {})).rejects.toThrow();
  });

  it("21 GitHub kesintisinde sistem çalışmaya devam eder", async () => {
    const down = (async () => { throw new Error("ECONNRESET"); }) as unknown as typeof fetch;
    const r = await apps.fetchGithubSummary("octocat", down);
    expect(r.ok).toBe(false);
    const http500 = (async () => new Response("x", { status: 503 })) as unknown as typeof fetch;
    expect((await apps.fetchGithubSummary("octocat", http500)).ok).toBe(false);
  });

  it("22 İptal edilen belge geçersizdir", async () => {
    const ev = await makeEvent("AFTER");
    const org = await makeUser(), u = await makeUser();
    await grant(org.id, ev.id, "ORGANIZER");
    const c = await db.certificate.create({ data: { eventId: ev.id, userId: u.id, type: "PARTICIPANT", title: "Katılım", body: "x", serial: `GJ-2026-TEST${Math.floor(Math.random() * 1e4)}` } });
    expect((await certs.verifyCertificate(c.serial))!.valid).toBe(true);
    await certs.revokeCertificate(P(org), c.id, "Hatalı düzenlendi");
    expect((await certs.verifyCertificate(c.serial))!.valid).toBe(false);
    expect(await certs.verifyCertificate("GJ-2026-YOKBOYLE")).toBeNull();
  });

  it("23 HTML5 oyun izoledir: imzalı oynatma jetonu taklit edilemez / süresi dolar", async () => {
    const tok = games.playToken("abcdefghijk123");
    expect(games.verifyPlayToken(tok)).toBe("abcdefghijk123");
    expect(games.verifyPlayToken(tok.replace("abcdefghijk123", "zzzzzzzzzzz123"))).toBeNull();
    expect(games.verifyPlayToken(games.playToken("abcdefghijk123", Date.now() - 7 * 3600_000))).toBeNull();
    // Yayınlanmamış oyun dışarıdan erişilemez
    const s = await jamSetup();
    const v = await games.submitGameVersion(P(s.members[0]!), s.team.id, gameInput, {});
    expect(await games.canAccessGameVersion(null, v.id)).toBeNull();
    expect(await games.canAccessGameVersion(P(await makeUser()), v.id)).toBeNull();
  });

  it("24 Eş zamanlı oylar tutarlı kalır (kişi başı tek oy)", async () => {
    const s = await jamSetup("AFTER");
    const game = await db.game.create({ data: { eventId: s.ev.id, teamId: s.team.id, slug: `g-${Date.now()}`, publishedAt: new Date() } });
    await db.event.update({ where: { id: s.ev.id }, data: { resultsAt: new Date(Date.now() + 86400_000), votingEnd: new Date(Date.now() + 86400_000) } });
    const voter = await makeUser();
    const r = await Promise.allSettled(Array.from({ length: 8 }, () => games.castVote(P(voter), game.id, `ip${Math.random()}`)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const voters = await Promise.all(Array.from({ length: 10 }, () => makeUser()));
    await Promise.all(voters.map((v) => games.castVote(P(v), game.id, `ip${Math.random()}`)));
    expect(await db.publicVote.count({ where: { gameId: game.id } })).toBe(11);
    await expect(games.castVote(P(s.members[0]!), game.id, "ipx")).rejects.toThrow(/Kendi takımınıza/);
  });
});

describe("Ek güvenlik", () => {
  it("Giriş: kaba kuvvet sonrası hesap kilitlenir, hata mesajı kullanıcı varlığını sızdırmaz", async () => {
    const { hashPassword } = await import("@/server/auth/password");
    const u = await db.user.create({ data: { email: `lock${Date.now()}@example.test`, name: "L", passwordHash: await hashPassword("DogruSifre2026") } });
    for (let i = 0; i < 5; i++) await expect(auth.login(u.email, "yanlis", `ip-${i}`)).rejects.toThrow("E-posta veya şifre hatalı.");
    await expect(auth.login(u.email, "DogruSifre2026", "ip-z")).rejects.toThrow(/kilitlendi/);
    await expect(auth.login("yok@example.test", "x", "ip-q")).rejects.toThrow("E-posta veya şifre hatalı.");
  });
  it("Pasif hesap giriş yapamaz", async () => {
    const { hashPassword } = await import("@/server/auth/password");
    const u = await db.user.create({ data: { email: `p${Date.now()}@example.test`, name: "P", passwordHash: await hashPassword("DogruSifre2026"), isActive: false } });
    await expect(auth.login(u.email, "DogruSifre2026", "ip-p")).rejects.toThrow(/pasif/);
  });
  it("Yaratıcı girdiler takım dışından okunamaz", async () => {
    const s = await jamSetup();
    const outsider = await makeUser(); await grant(outsider.id, s.ev.id, "PARTICIPANT");
    await expect(teams.teamCreativeInputs(P(outsider), s.team.id)).rejects.toThrow(/yetkiniz/);
    await teams.teamCreativeInputs(P(s.members[1]!), s.team.id);
  });
  it("Organizatör olmayan dosya: başka kullanıcının özel medya dosyası okunamaz", async () => {
    const u = await makeUser(), o = await makeUser();
    const f = await makeFile(u.id, "MATERIAL");
    expect(await canReadFile(P(o), f.id)).toBeNull();
  });
});
