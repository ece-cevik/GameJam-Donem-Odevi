import "server-only";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { notFound } from "../errors";
import { requireOrganizer, type Principal } from "../auth/authz";
import { optionalUrl } from "@/lib/validation";

export async function addSponsor(p: Principal, eventId: string, input: Record<string, unknown>, logoFileId?: string) {
  await requireOrganizer(p, eventId);
  const d = z
    .object({ name: z.string().trim().min(2).max(100), url: optionalUrl, tier: z.string().trim().min(2).max(40), cashAmount: z.coerce.number().min(0).max(1e9), inKind: z.string().trim().max(500).optional() })
    .parse(input);
  await db.$transaction(async (tx) => {
    await tx.sponsor.create({ data: { eventId, name: d.name, url: d.url ?? null, tier: d.tier, cashAmount: d.cashAmount, inKind: d.inKind || null, logoFileId: logoFileId ?? null } });
    if (d.cashAmount > 0) await tx.budgetItem.create({ data: { eventId, kind: "INCOME", category: "Sponsorluk", amount: d.cashAmount, description: `${d.name} nakdi destek`, date: new Date() } });
    await audit({ actorId: p.id, action: "sponsor.add", entityType: "Event", entityId: eventId, eventId }, tx);
  });
}

export async function addBudgetItem(p: Principal, eventId: string, input: Record<string, unknown>) {
  await requireOrganizer(p, eventId);
  const d = z
    .object({ kind: z.enum(["INCOME", "EXPENSE"]), category: z.string().trim().min(2).max(60), amount: z.coerce.number().positive().max(1e9), description: z.string().trim().min(2).max(300), date: z.coerce.date() })
    .parse(input);
  await db.budgetItem.create({ data: { ...d, eventId } });
  await audit({ actorId: p.id, action: "budget.add", entityType: "Event", entityId: eventId, eventId, meta: { kind: d.kind, amount: d.amount } });
}

export async function deleteBudgetItem(p: Principal, id: string) {
  const b = await db.budgetItem.findUnique({ where: { id } });
  if (!b) throw notFound();
  await requireOrganizer(p, b.eventId);
  await db.budgetItem.delete({ where: { id } });
  await audit({ actorId: p.id, action: "budget.delete", entityType: "BudgetItem", entityId: id, eventId: b.eventId, meta: { amount: Number(b.amount) } });
}

/** Bütçe özeti: eğitmen maliyetleri (hakedişler) otomatik gider olarak yansıtılır */
export async function budgetSummary(eventId: string) {
  const items = await db.budgetItem.findMany({ where: { eventId }, orderBy: { date: "desc" } });
  const payouts = await db.payout.aggregate({ where: { eventId }, _sum: { amount: true } });
  const income = items.filter((i) => i.kind === "INCOME").reduce((s, i) => s + Number(i.amount), 0);
  const manualExpense = items.filter((i) => i.kind === "EXPENSE").reduce((s, i) => s + Number(i.amount), 0);
  const trainingCost = Number(payouts._sum.amount ?? 0);
  const byCategory: Record<string, number> = { "Eğitmen ücretleri": trainingCost };
  for (const i of items.filter((x) => x.kind === "EXPENSE")) byCategory[i.category] = (byCategory[i.category] ?? 0) + Number(i.amount);
  return { items, income, expense: manualExpense + trainingCost, trainingCost, balance: income - manualExpense - trainingCost, byCategory };
}

export async function addEquipment(p: Principal, eventId: string, input: Record<string, unknown>) {
  await requireOrganizer(p, eventId);
  const d = z.object({ name: z.string().trim().min(2).max(100), serial: z.string().trim().max(60).optional(), assignedTeamId: z.string().optional(), workspace: z.string().trim().max(60).optional() }).parse(input);
  if (d.assignedTeamId) {
    const t = await db.team.findUnique({ where: { id: d.assignedTeamId } });
    if (!t || t.eventId !== eventId) throw notFound();
  }
  await db.equipment.create({ data: { eventId, name: d.name, serial: d.serial || null, assignedTeamId: d.assignedTeamId || null, workspace: d.workspace || null } });
}

export async function addMeal(p: Principal, eventId: string, input: Record<string, unknown>) {
  await requireOrganizer(p, eventId);
  const d = z.object({ date: z.coerce.date(), meal: z.string().trim().min(2).max(60), headcount: z.coerce.number().int().min(0).max(10000), note: z.string().trim().max(300).optional() }).parse(input);
  await db.mealPlan.create({ data: { ...d, note: d.note || null, eventId } });
}

export async function addOrgTask(p: Principal, eventId: string, title: string, assigneeId?: string) {
  await requireOrganizer(p, eventId);
  if (assigneeId) {
    const ok = await db.eventRole.findFirst({ where: { eventId, userId: assigneeId, role: "ORGANIZER", revokedAt: null } });
    if (!ok) throw notFound();
  }
  await db.organizerTask.create({ data: { eventId, title: z.string().trim().min(2).max(200).parse(title), assigneeId: assigneeId || null } });
}

export async function setOrgTaskStatus(p: Principal, id: string, status: "TODO" | "DOING" | "DONE") {
  const t = await db.organizerTask.findUnique({ where: { id } });
  if (!t) throw notFound();
  await requireOrganizer(p, t.eventId);
  await db.organizerTask.update({ where: { id }, data: { status } });
}
