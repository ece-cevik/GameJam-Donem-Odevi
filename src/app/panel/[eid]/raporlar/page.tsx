import { requirePanel } from "@/server/panel";
import { eventStats, yearComparison } from "@/server/services/stats";
import { Bars } from "@/components/bars";
import { Card, PageHeader, Stat, Table, Td } from "@/components/ui";
import { APP_STATUS_LABEL, CATEGORY_LABEL, fmtMoney } from "@/lib/phase";

export default async function Reports({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor } = await requirePanel(eid);
  const [s, years] = await Promise.all([eventStats(actor, eid), yearComparison(actor)]);
  const relabel = (o: Record<string, number>, m: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [m[k] ?? k, v]));
  const ex = (k: string, l: string) => <span className="flex gap-1"><a className="text-brand" href={`/api/disa-aktar/${eid}/${k}?format=xlsx`}>{l} Excel</a>·<a className="text-brand" href={`/api/disa-aktar/${eid}/${k}`}>CSV</a>·<a className="text-brand" href={`/api/disa-aktar/${eid}/${k}?format=pdf`}>PDF</a></span>;
  return (
    <div className="space-y-6">
      <PageHeader title="Raporlar ve istatistikler" />
      <Card title="Dışa aktar"><div className="flex flex-wrap gap-4 text-sm">{ex("applications", "Başvurular")}{ex("attendance", "Devam")}{ex("payouts", "Hakediş")}{ex("budget", "Bütçe")}{ex("results", "Sonuçlar")}</div><p className="mt-2 text-xs text-muted">Her dışa aktarma kişisel veri içerebileceği için denetim kaydına yazılır.</p></Card>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Başvuru" value={s.applications.total} hint={`${s.applications.repeat} tekrar başvuru`} />
        <Stat label="Eğitim saati" value={`${s.trainings.actualHours} / ${s.trainings.plannedHours}`} hint="Gerçekleşen / planlanan" />
        <Stat label="Ortalama devam" value={`%${s.attendance.avgPct}`} hint={`${s.attendance.below}/${s.attendance.participants} kişi eşiğin altında`} />
        <Stat label="Teslim" value={`${s.teams.submitted}/${s.teams.count}`} hint="Kesin teslim / takım" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Başvuru durumu"><Bars label="Durumlara göre başvuru" data={relabel(s.applications.byStatus, APP_STATUS_LABEL)} /></Card>
        <Card title="Kategori"><Bars label="Kategoriye göre başvuru" data={relabel(s.applications.byCategory, CATEGORY_LABEL)} /></Card>
        <Card title="Fakülte"><Bars label="Fakülteye göre başvuru" data={s.applications.byFaculty} /></Card>
        <Card title="Sınıf"><Bars label="Sınıfa göre başvuru" data={s.applications.byClass} /></Card>
        <Card title="Bölüm"><Bars label="Bölüme göre başvuru" data={s.applications.byDepartment} /></Card>
        <Card title="Hakediş durumu"><Table head={["Durum", "Adet", "Tutar"]} empty={!s.payouts.length}>{s.payouts.map((p) => <tr key={p.status}><Td>{p.status}</Td><Td>{p.count}</Td><Td>{fmtMoney(p.total)}</Td></tr>)}</Table></Card>
        <Card title="Jüri ilerlemesi"><Table head={["Jüri", "Onaylı", "Toplam"]} empty={!s.jury.length}>{s.jury.map((j) => <tr key={j.user.id}><Td>{j.user.name}</Td><Td>{j.submitted}</Td><Td>{j.total}</Td></tr>)}</Table></Card>
        <Card title="Bütçe"><p className="text-sm">Gelir {fmtMoney(s.budget.income)} · Gider {fmtMoney(s.budget.expense)} · Bakiye <b>{fmtMoney(s.budget.balance)}</b></p></Card>
      </div>
      <Card title="Yıllar arası karşılaştırma">
        <Table head={["Etkinlik", "Yıl", "Başvuru", "Katılımcı", "Eğitim", "Takım", "Oyun"]} empty={!years.length}>
          {years.map((y) => <tr key={y.name + y.year}><Td>{y.name}</Td><Td>{y.year}</Td><Td>{y.applications}</Td><Td>{y.confirmed}</Td><Td>{y.trainings}</Td><Td>{y.teams}</Td><Td>{y.games}</Td></tr>)}
        </Table>
      </Card>
    </div>
  );
}
