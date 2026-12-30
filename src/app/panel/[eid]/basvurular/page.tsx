import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { rankApplications } from "@/server/services/applications";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { CriteriaRows } from "@/components/criteria-editor";
import { Badge, Card, PageHeader, Table, Td, inputCls } from "@/components/ui";
import { APP_STATUS_LABEL, CATEGORY_LABEL } from "@/lib/phase";
import { autoSelectAction } from "@/app/actions/org";
import { selectionCriteriaAction } from "@/app/actions/jam";

const PAGE = 25;
export default async function Applications({ params, searchParams }: { params: Promise<{ eid: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { eid } = await params;
  const sp = await searchParams;
  const { actor, event } = await requirePanel(eid);
  const category = sp.kategori === "PROGRAMMER" || sp.kategori === "DESIGNER" ? sp.kategori : undefined;
  const status = sp.durum && sp.durum in APP_STATUS_LABEL ? sp.durum : undefined;
  const classYear = Number(sp.sinif) || undefined;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const [rows, criteria, faculties] = await Promise.all([
    rankApplications(eid, { category, status, q: sp.q?.slice(0, 60), classYear, facultyId: sp.fakulte || undefined }),
    db.selectionCriterion.findMany({ where: { eventId: eid }, orderBy: { order: "asc" } }),
    db.faculty.findMany({ orderBy: { name: "asc" } }),
  ]);
  const pageRows = rows.slice((page - 1) * PAGE, page * PAGE);
  const qs = (p: number) => new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as Record<string, string>, sayfa: String(p) }).toString();
  const tone = (s: string) => (s === "CONFIRMED" || s === "INVITED" ? "ok" : s === "REJECTED" ? "danger" : s === "WAITLISTED" ? "warn" : "default") as "ok";
  return (
    <div className="space-y-6">
      <PageHeader title="Başvurular ve seçim" subtitle={`Puan sıralaması: organizatör ortalaması + sınıf önceliği + önceki ret önceliği. Kontenjan: ${event.programmerQuota} yazılımcı, ${event.designerQuota} tasarımcı.`}
        actions={<>
          <a href={`/api/disa-aktar/${eid}/applications?format=xlsx`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">Excel</a>
          <a href={`/api/disa-aktar/${eid}/applications`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">CSV</a>
        </>}
      />
      <form className="glass flex flex-wrap gap-2 rounded-none p-3" role="search">
        <input name="q" defaultValue={sp.q} placeholder="Ad veya öğrenci no" aria-label="Ara" className={`${inputCls} max-w-56`} />
        <select name="kategori" defaultValue={category ?? ""} aria-label="Kategori" className={`${inputCls} max-w-40`}><option value="">Tüm kategoriler</option><option value="PROGRAMMER">Yazılımcı</option><option value="DESIGNER">Tasarımcı</option></select>
        <select name="durum" defaultValue={status ?? ""} aria-label="Durum" className={`${inputCls} max-w-48`}><option value="">Tüm durumlar</option>{Object.entries(APP_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select name="sinif" defaultValue={classYear ?? ""} aria-label="Sınıf" className={`${inputCls} max-w-32`}><option value="">Tüm sınıflar</option>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}. sınıf</option>)}</select>
        <select name="fakulte" defaultValue={sp.fakulte ?? ""} aria-label="Fakülte" className={`${inputCls} max-w-56`}><option value="">Tüm fakülteler</option>{faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <button className="h-10 rounded-none bg-brand px-4 text-sm font-medium text-white">Filtrele</button>
      </form>
      <Table head={["#", "Ad", "Kategori", "Bölüm / Sınıf", "GNO", "Puan", "Öncelik", "Nihai", "Durum", ""]} empty={!rows.length}>
        {pageRows.map((a, i) => (
          <tr key={a.id}>
            <Td className="tabular-nums text-muted">{(page - 1) * PAGE + i + 1}</Td>
            <Td><div className="font-medium">{a.fullName}</div><div className="flex gap-1">{a.priorRejected && <Badge tone="warn">Önceki ret</Badge>}{a.studentVerified && <Badge tone="ok">Doğrulandı</Badge>}</div></Td>
            <Td>{CATEGORY_LABEL[a.category]}</Td>
            <Td className="text-muted">{a.department.name} · {a.classYear}.</Td>
            <Td className="tabular-nums">{Number(a.gpa).toFixed(2)}</Td>
            <Td className="tabular-nums">{a.avgScore} <span className="text-xs text-muted">({a.reviews.length}){a.reviews.some((r) => r.reviewerId === actor.id) ? " ✓" : ""}</span></Td>
            <Td className="tabular-nums">+{a.bonus}</Td>
            <Td className="font-semibold tabular-nums">{a.finalScore}</Td>
            <Td><Badge tone={tone(a.status)}>{APP_STATUS_LABEL[a.status]}</Badge></Td>
            <Td><Link href={`/panel/${eid}/basvurular/${a.id}`} className="text-brand">İncele</Link></Td>
          </tr>
        ))}
      </Table>
      {rows.length > PAGE && (
        <nav className="flex gap-2" aria-label="Sayfalama">
          {Array.from({ length: Math.ceil(rows.length / PAGE) }, (_, i) => i + 1).map((p) => <Link key={p} href={`?${qs(p)}`} aria-current={p === page ? "page" : undefined} className={`grid size-9 place-items-center rounded-none text-sm ${p === page ? "bg-brand text-white" : "glass"}`}>{p}</Link>)}
        </nav>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Değerlendirme kriterleri (dinamik)">
          <ActionForm action={selectionCriteriaAction}>
            <input type="hidden" name="eventId" value={eid} />
            <CriteriaRows rows={criteria} />
            <p className="text-xs text-muted">Ağırlıkların toplamı 100 olmalıdır. Puanlama başladıktan sonra değiştirilemez.</p>
            <Submit>Kriterleri kaydet</Submit>
          </ActionForm>
        </Card>
        <Card title="Asil / yedek listeyi oluştur">
          <p className="mb-3 text-sm text-muted">En az bir organizatör tarafından puanlanmış, değerlendirmedeki başvurular puan sırasına göre boş kontenjanlara kabul edilir; sonraki adaylar yedek listeye alınır. Kabul edilenlere aktivasyon e-postası gönderilir.</p>
          <ActionForm action={autoSelectAction}>
            <input type="hidden" name="eventId" value={eid} />
            <Field name="waitlist" label="Kategori başına yedek sayısı" type="number" min={0} max={50} defaultValue={4} />
            <ConfirmButton variant="primary" message="Puan sıralamasına göre kabul ve yedek kararları verilecek, adaylara e-posta gönderilecek.">Listeyi oluştur</ConfirmButton>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
