import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { budgetSummary } from "@/server/services/resources";
import { fileUrl } from "@/server/queries";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Bars } from "@/components/bars";
import { Badge, Card, PageHeader, Stat, Table, Td, inputCls } from "@/components/ui";
import { fmtDate, fmtMoney } from "@/lib/phase";
import { budgetAction, deleteBudgetAction, equipmentAction, mealAction, orgTaskAction, orgTaskStatusAction, sponsorAction } from "@/app/actions/misc";

const TS = { TODO: "Yapılacak", DOING: "Yapılıyor", DONE: "Bitti" } as const;
export default async function Resources({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  await requirePanel(eid);
  const [sponsors, budget, equipment, meals, tasks, teams, orgs] = await Promise.all([
    db.sponsor.findMany({ where: { eventId: eid } }), budgetSummary(eid), db.equipment.findMany({ where: { eventId: eid } }),
    db.mealPlan.findMany({ where: { eventId: eid }, orderBy: { date: "asc" } }), db.organizerTask.findMany({ where: { eventId: eid }, orderBy: { createdAt: "asc" } }),
    db.team.findMany({ where: { eventId: eid }, select: { id: true, name: true } }),
    db.eventRole.findMany({ where: { eventId: eid, role: "ORGANIZER", revokedAt: null }, include: { user: { select: { id: true, name: true } } } }),
  ]);
  const hidden = <input type="hidden" name="eventId" value={eid} />;
  return (
    <div className="space-y-6">
      <PageHeader title="Sponsor, bütçe ve kaynaklar" actions={<a href={`/api/disa-aktar/${eid}/budget?format=xlsx`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">Maliyet raporu (Excel)</a>} />
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Gelir" value={fmtMoney(budget.income)} /><Stat label="Gider" value={fmtMoney(budget.expense)} /><Stat label="Eğitmen maliyeti" value={fmtMoney(budget.trainingCost)} hint="Hakedişlerden otomatik" /><Stat label="Bakiye" value={fmtMoney(budget.balance)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Harcama kategorileri"><Bars data={budget.byCategory} label="Kategori bazında gider" format={fmtMoney} /></Card>
        <Card title="Gelir / gider ekle">
          <ActionForm action={budgetAction} resetOnSuccess>{hidden}
            <div className="grid gap-3 md:grid-cols-2">
              <Field name="kind" label="Tür" as="select" required options={[{ value: "EXPENSE", label: "Gider" }, { value: "INCOME", label: "Gelir" }]} />
              <Field name="category" label="Kategori" required placeholder="Yemek, ekipman…" />
              <Field name="amount" label="Tutar (₺)" type="number" step="0.01" min={0} required />
              <Field name="date" label="Tarih" type="date" required />
            </div>
            <Field name="description" label="Açıklama" required /><Submit>Ekle</Submit>
          </ActionForm>
        </Card>
      </div>
      <Card title="Bütçe kalemleri">
        <Table head={["Tarih", "Tür", "Kategori", "Tutar", "Açıklama", ""]} empty={!budget.items.length}>
          {budget.items.map((i) => <tr key={i.id}><Td>{fmtDate(i.date)}</Td><Td><Badge tone={i.kind === "INCOME" ? "ok" : "default"}>{i.kind === "INCOME" ? "Gelir" : "Gider"}</Badge></Td><Td>{i.category}</Td><Td className="tabular-nums">{fmtMoney(Number(i.amount))}</Td><Td>{i.description}</Td>
            <Td><ActionForm action={deleteBudgetAction} className="space-y-0"><input type="hidden" name="id" value={i.id} /><ConfirmButton message="Kalem silinecek (denetim kaydına yazılır).">Sil</ConfirmButton></ActionForm></Td></tr>)}
        </Table>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Sponsorlar">
          <ul className="mb-4 space-y-2 text-sm">{sponsors.map((s) => <li key={s.id} className="flex items-center gap-3">{s.logoFileId && <img src={fileUrl(s.logoFileId)!} alt="" className="h-6" />}<b>{s.name}</b><Badge>{s.tier}</Badge><span className="text-muted">{fmtMoney(Number(s.cashAmount))}{s.inKind && ` + ${s.inKind}`}</span></li>)}</ul>
          <ActionForm action={sponsorAction} resetOnSuccess>{hidden}
            <div className="grid gap-3 md:grid-cols-2">
              <Field name="name" label="Ad" required /><Field name="tier" label="Kategori" required placeholder="Altın, gümüş…" />
              <Field name="url" label="Bağlantı" type="url" /><Field name="cashAmount" label="Nakdi destek (₺)" type="number" min={0} defaultValue={0} />
              <Field name="inKind" label="Ayni destek" /><Field name="logo" label="Logo" type="file" accept="image/png,image/jpeg,image/webp" />
            </div><Submit>Sponsor ekle</Submit>
          </ActionForm>
        </Card>
        <Card title="Organizatör görevleri">
          <ul className="mb-4 space-y-2 text-sm">{tasks.map((t) => <li key={t.id} className="flex items-center justify-between gap-2"><span>{t.title} <span className="text-muted">· {orgs.find((o) => o.userId === t.assigneeId)?.user.name ?? "atanmamış"}</span></span>
            <ActionForm action={orgTaskStatusAction} className="space-y-0"><input type="hidden" name="id" value={t.id} /><select name="status" defaultValue={t.status} aria-label="Durum" className={`${inputCls} h-8 w-32 py-0`}>{Object.entries(TS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select> <Submit variant="secondary">✓</Submit></ActionForm></li>)}</ul>
          <ActionForm action={orgTaskAction} resetOnSuccess className="flex flex-wrap gap-2 space-y-0">{hidden}
            <input name="title" required placeholder="Görev" aria-label="Görev" className={`${inputCls} flex-1`} />
            <select name="assigneeId" aria-label="Sorumlu" className={`${inputCls} w-40`}><option value="">Atanmamış</option>{orgs.map((o) => <option key={o.userId} value={o.userId}>{o.user.name}</option>)}</select><Submit variant="secondary">Ekle</Submit>
          </ActionForm>
        </Card>
        <Card title="Ekipman envanteri ve çalışma alanı">
          <ul className="mb-4 space-y-1 text-sm">{equipment.map((e) => <li key={e.id}>{e.name} {e.serial && <span className="font-mono text-xs text-muted">{e.serial}</span>} → {teams.find((t) => t.id === e.assignedTeamId)?.name ?? "—"} {e.workspace && `· ${e.workspace}`}</li>)}</ul>
          <ActionForm action={equipmentAction} resetOnSuccess>{hidden}
            <div className="grid gap-3 md:grid-cols-2"><Field name="name" label="Ekipman" required /><Field name="serial" label="Seri no" /><Field name="assignedTeamId" label="Takım" as="select" options={teams.map((t) => ({ value: t.id, label: t.name }))} /><Field name="workspace" label="Çalışma alanı" /></div><Submit variant="secondary">Ekle</Submit>
          </ActionForm>
        </Card>
        <Card title="Yemek / ikram planı">
          <ul className="mb-4 space-y-1 text-sm">{meals.map((m) => <li key={m.id}>{fmtDate(m.date)} · {m.meal} · {m.headcount} kişi {m.note && <span className="text-muted">({m.note})</span>}</li>)}</ul>
          <ActionForm action={mealAction} resetOnSuccess>{hidden}
            <div className="grid gap-3 md:grid-cols-2"><Field name="date" label="Tarih" type="date" required /><Field name="meal" label="Öğün" required /><Field name="headcount" label="Kişi sayısı" type="number" min={0} required /><Field name="note" label="Not" /></div><Submit variant="secondary">Ekle</Submit>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
