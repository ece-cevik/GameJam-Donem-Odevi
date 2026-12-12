import "server-only";
import { db } from "../db";
import { requireOrganizer, type Principal } from "../auth/authz";
import { attendanceSummary } from "./trainings";
import { budgetSummary } from "./resources";
import { computeResults, juryProgress } from "./games";
import type { Table } from "../export";
import { APP_STATUS_LABEL, CATEGORY_LABEL } from "@/lib/phase";

export async function eventStats(p: Principal, eventId: string) {
  await requireOrganizer(p, eventId);
  const apps = await db.application.findMany({ where: { eventId }, include: { department: { include: { faculty: true } } } });
  const group = <K extends string>(f: (a: (typeof apps)[number]) => K) =>
    apps.reduce<Record<string, number>>((acc, a) => ((acc[f(a)] = (acc[f(a)] ?? 0) + 1), acc), {});
  const trainings = await db.training.findMany({ where: { eventId } });
  const plannedMin = trainings.reduce((s, t) => s + (t.endsAt.getTime() - t.startsAt.getTime()) / 60000, 0);
  const actualMin = trainings.reduce((s, t) => s + (t.actualMinutes ?? 0), 0);
  const att = await attendanceSummary(eventId);
  const teams = await db.team.findMany({ where: { eventId }, include: { game: { include: { versions: { select: { id: true } } } } } });
  const payouts = await db.payout.groupBy({ by: ["status"], where: { eventId }, _sum: { amount: true }, _count: true });
  return {
    applications: {
      total: apps.length,
      byStatus: group((a) => a.status),
      byCategory: group((a) => a.category),
      byFaculty: group((a) => a.department.faculty.name),
      byDepartment: group((a) => a.department.name),
      byClass: group((a) => `${a.classYear}. sınıf`),
      repeat: apps.filter((a) => a.priorRejected).length,
    },
    trainings: { count: trainings.length, plannedHours: Math.round(plannedMin / 6) / 10, actualHours: Math.round(actualMin / 6) / 10 },
    attendance: { avgPct: att.length ? Math.round(att.reduce((s, a) => s + a.pct, 0) / att.length) : 0, below: att.filter((a) => !a.meets).length, participants: att.length },
    teams: { count: teams.length, submitted: teams.filter((t) => t.game?.finalVersionId).length, withVersions: teams.filter((t) => t.game?.versions.length).length },
    payouts: payouts.map((x) => ({ status: x.status, count: x._count, total: Number(x._sum.amount ?? 0) })),
    budget: await budgetSummary(eventId),
    jury: await juryProgress(p, eventId),
    results: (await computeResults(eventId)).slice(0, 10).map((r) => ({ team: r.game.team.name, title: r.game.finalVersion?.title, score: r.score, votes: r.votes })),
  };
}

/** Yıllar arası karşılaştırma */
export async function yearComparison(p: Principal) {
  if (!p.isSystemAdmin) {
    const n = await db.eventRole.count({ where: { userId: p.id, role: "ORGANIZER", revokedAt: null } });
    if (!n) return [];
  }
  const events = await db.event.findMany({ orderBy: { year: "asc" }, include: { _count: { select: { applications: true, teams: true, games: true, trainings: true } } } });
  const out = [];
  for (const e of events) {
    const confirmed = await db.application.count({ where: { eventId: e.id, status: "CONFIRMED" } });
    out.push({ name: e.name, year: e.year, applications: e._count.applications, confirmed, teams: e._count.teams, games: e._count.games, trainings: e._count.trainings });
  }
  return out;
}

export async function exportTable(p: Principal, eventId: string, kind: string): Promise<{ name: string; table: Table }> {
  await requireOrganizer(p, eventId);
  if (kind === "applications") {
    const { rankApplications } = await import("./applications");
    const rows = await rankApplications(eventId);
    return {
      name: "basvurular",
      table: {
        headers: ["Sıra", "Ad Soyad", "Öğrenci No", "E-posta", "Fakülte", "Bölüm", "Sınıf", "GNO", "Kategori", "Durum", "Ort. Puan", "Öncelik", "Nihai Puan", "Önceki ret", "Öğrenci doğrulandı"],
        rows: rows.map((a, i) => [i + 1, a.fullName, a.studentNo, a.email, a.department.faculty.name, a.department.name, a.classYear, Number(a.gpa), CATEGORY_LABEL[a.category], APP_STATUS_LABEL[a.status], a.avgScore, a.bonus, a.finalScore, a.priorRejected ? "Evet" : "Hayır", a.studentVerified ? "Evet" : "Hayır"]),
      },
    };
  }
  if (kind === "payouts") {
    const rows = await db.payout.findMany({ where: { eventId }, include: { user: true, training: true } });
    return {
      name: "hakedisler",
      table: {
        headers: ["Kişi", "Rol", "Eğitim", "Onaylı dk", "Saatlik ücret", "Tutar", "Durum", "Ödeme tarihi", "Açıklama"],
        rows: rows.map((r) => [r.user.name, r.role === "INSTRUCTOR" ? "Eğitmen" : "Yardımcı", r.training.title, r.approvedMinutes, Number(r.hourlyRate), Number(r.amount), r.status, r.paidAt, r.paymentNote]),
      },
    };
  }
  if (kind === "attendance") {
    const rows = await attendanceSummary(eventId);
    return {
      name: "devam",
      table: { headers: ["Ad", "E-posta", "Toplam", "Var", "Geç", "Mazeretli", "Devamsız", "Oran %", "Koşul"], rows: rows.map((r) => [r.user.name, r.user.email, r.total, r.present, r.late, r.excused, r.absent, r.pct, r.meets ? "Sağlıyor" : "Sağlamıyor"]) },
    };
  }
  if (kind === "budget") {
    const b = await budgetSummary(eventId);
    return {
      name: "butce",
      table: {
        headers: ["Tarih", "Tür", "Kategori", "Tutar", "Açıklama"],
        rows: [...b.items.map((i) => [i.date, i.kind === "INCOME" ? "Gelir" : "Gider", i.category, Number(i.amount), i.description] as (string | number | Date)[]), [new Date(), "Gider", "Eğitmen ücretleri", b.trainingCost, "Hakedişler toplamı (otomatik)"]],
      },
    };
  }
  if (kind === "results") {
    const r = await computeResults(eventId);
    return { name: "sonuclar", table: { headers: ["Sıra", "Takım", "Oyun", "Jüri puanı", "Değerlendirme sayısı", "Halk oyu"], rows: r.map((x, i) => [i + 1, x.game.team.name, x.game.finalVersion?.title ?? "", x.score, x.evalCount, x.votes]) } };
  }
  throw new Error("unknown export");
}
