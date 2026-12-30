import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { listPayouts } from "@/server/services/trainings";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader, Stat, Table, Td, inputCls } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/phase";
import { adjustPayoutAction, payoutStatusAction, setFeeRateAction } from "@/app/actions/training";

const ST = { PENDING_PAYMENT: ["Ödeme bekliyor", "warn"], APPROVED: ["Onaylandı", "brand"], PAID: ["Ödendi", "ok"] } as const;

export default async function Fees({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, isOrg } = await requirePanel(eid, "INSTRUCTOR", "ASSISTANT");
  // Eğitmen yalnızca kendi hakedişini görür (servis katmanında da zorlanır)
  const payouts = await listPayouts(actor, eid);
  const total = payouts.reduce((s, p) => s + Number(p.amount), 0);
  const minutes = payouts.reduce((s, p) => s + p.approvedMinutes, 0);
  const [rates, staff, trainings] = isOrg
    ? await Promise.all([
        db.feeRate.findMany({ where: { eventId: eid }, orderBy: { createdAt: "desc" } }),
        db.eventRole.findMany({ where: { eventId: eid, role: { in: ["INSTRUCTOR", "ASSISTANT"] }, revokedAt: null }, include: { user: { select: { id: true, name: true } } } }),
        db.training.findMany({ where: { eventId: eid }, select: { id: true, title: true } }),
      ])
    : [[], [], []];
  const perPerson = new Map<string, { name: string; minutes: number; amount: number }>();
  for (const p of payouts) {
    const x = perPerson.get(p.userId) ?? { name: p.user.name, minutes: 0, amount: 0 };
    x.minutes += p.approvedMinutes;
    x.amount += Number(p.amount);
    perPerson.set(p.userId, x);
  }
  const nameOf = (id: string | null) => staff.find((s) => s.user.id === id)?.user.name ?? "—";
  return (
    <div className="space-y-6">
      <PageHeader title={isOrg ? "Eğitmen ücretleri ve hakedişler" : "Hakedişlerim"} subtitle="Ücret, organizatörün onayladığı gerçekleşen süre × onay anındaki tarife ile otomatik hesaplanır. Tarife değişse de onaylı hakedişler korunur."
        actions={isOrg && <><a href={`/api/disa-aktar/${eid}/payouts?format=xlsx`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">Excel</a><a href={`/api/disa-aktar/${eid}/payouts`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">CSV</a></>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={isOrg ? "Toplam eğitim maliyeti" : "Toplam hakediş"} value={fmtMoney(total)} />
        <Stat label="Onaylı eğitim süresi" value={`${Math.round(minutes / 6) / 10} saat`} />
        <Stat label="Ödenen" value={fmtMoney(payouts.filter((p) => p.status === "PAID").reduce((s, p) => s + Number(p.amount), 0))} />
      </div>
      {isOrg && perPerson.size > 0 && (
        <Card title="Kişi bazında özet">
          <Table head={["Kişi", "Toplam süre", "Toplam hakediş"]}>{[...perPerson.values()].map((p) => <tr key={p.name}><Td>{p.name}</Td><Td>{Math.round(p.minutes / 6) / 10} saat</Td><Td className="font-medium">{fmtMoney(p.amount)}</Td></tr>)}</Table>
        </Card>
      )}
      <Card title="Hakedişler">
        <Table head={["Eğitim", ...(isOrg ? ["Kişi"] : []), "Rol", "Süre", "Tarife", "Tutar", "Durum", ...(isOrg ? ["İşlem"] : [])]} empty={!payouts.length}>
          {payouts.map((p) => (
            <tr key={p.id}>
              <Td><div>{p.training.title}</div><div className="text-xs text-muted">{fmtDate(p.training.startsAt)}</div>{p.adjustments.map((a) => <div key={a.id} className="text-xs text-warn">Düzeltme: {a.oldMinutes}→{a.newMinutes} dk · {a.reason}</div>)}</Td>
              {isOrg && <Td>{p.user.name}</Td>}
              <Td>{p.role === "INSTRUCTOR" ? "Eğitmen" : "Yardımcı"}</Td>
              <Td className="tabular-nums">{p.approvedMinutes} dk</Td>
              <Td className="tabular-nums">{fmtMoney(Number(p.hourlyRate))}/sa</Td>
              <Td className="font-medium tabular-nums">{fmtMoney(Number(p.amount))}</Td>
              <Td><Badge tone={ST[p.status][1]}>{ST[p.status][0]}</Badge>{p.paidAt && <div className="text-xs text-muted">{fmtDate(p.paidAt)} {p.paymentNote}</div>}</Td>
              {isOrg && (
                <Td>
                  <div className="space-y-1">
                    {p.status === "PENDING_PAYMENT" && <ActionForm action={payoutStatusAction} className="space-y-0"><input type="hidden" name="payoutId" value={p.id} /><input type="hidden" name="status" value="APPROVED" /><Submit variant="secondary">Onayla</Submit></ActionForm>}
                    {p.status === "APPROVED" && (
                      <ActionForm action={payoutStatusAction} className="flex gap-1 space-y-0"><input type="hidden" name="payoutId" value={p.id} /><input type="hidden" name="status" value="PAID" />
                        <input type="date" name="paidAt" aria-label="Ödeme tarihi" className={`${inputCls} h-8 w-36 py-0`} /><input name="note" aria-label="Açıklama" placeholder="Açıklama" className={`${inputCls} h-8 w-28 py-0`} /><Submit variant="secondary">Ödendi</Submit>
                      </ActionForm>
                    )}
                    {p.status !== "PAID" && (
                      <details><summary className="cursor-pointer text-xs text-brand">Süre düzelt</summary>
                        <ActionForm action={adjustPayoutAction} className="mt-1 flex gap-1 space-y-0"><input type="hidden" name="payoutId" value={p.id} />
                          <input type="number" name="minutes" defaultValue={p.approvedMinutes} aria-label="Yeni süre" className={`${inputCls} h-8 w-20 py-0`} /><input name="reason" required placeholder="Gerekçe" aria-label="Gerekçe" className={`${inputCls} h-8 w-32 py-0`} /><Submit variant="secondary">Kaydet</Submit>
                        </ActionForm>
                      </details>
                    )}
                  </div>
                </Td>
              )}
            </tr>
          ))}
        </Table>
      </Card>
      {isOrg && (
        <Card title="Ücret tarifeleri">
          <ActionForm action={setFeeRateAction} className="grid gap-3 md:grid-cols-5 md:items-end md:space-y-0">
            <input type="hidden" name="eventId" value={eid} />
            <Field name="role" label="Rol" as="select" required options={[{ value: "INSTRUCTOR", label: "Eğitmen" }, { value: "ASSISTANT", label: "Yardımcı eğitmen" }]} />
            <Field name="hourlyRate" label="Saatlik ücret (₺)" type="number" min={0} step="0.01" required />
            <Field name="userId" label="Kişiye özel (ops.)" as="select" options={staff.map((s) => ({ value: s.user.id, label: s.user.name }))} />
            <Field name="trainingId" label="Eğitime özel (ops.)" as="select" options={trainings.map((t) => ({ value: t.id, label: t.title }))} />
            <Submit>Tarife ekle</Submit>
          </ActionForm>
          <p className="mt-2 text-xs text-muted">Öncelik: kişi+eğitim → eğitim → kişi → rol varsayılanı. Yeni tarife eskisini geçersiz kılar; onaylanmış hakedişler değişmez.</p>
          <div className="mt-4"><Table head={["Rol", "Kişi", "Eğitim", "Ücret", "Durum", "Tarih"]} empty={!rates.length}>
            {rates.map((r) => <tr key={r.id} className={r.supersededAt ? "opacity-50" : ""}><Td>{r.role === "INSTRUCTOR" ? "Eğitmen" : "Yardımcı"}</Td><Td>{nameOf(r.userId)}</Td><Td>{trainings.find((t) => t.id === r.trainingId)?.title ?? "—"}</Td><Td>{fmtMoney(Number(r.hourlyRate))}</Td><Td>{r.supersededAt ? "Geçmiş" : <Badge tone="ok">Geçerli</Badge>}</Td><Td className="text-muted">{fmtDateTime(r.createdAt)}</Td></tr>)}
          </Table></div>
        </Card>
      )}
    </div>
  );
}
