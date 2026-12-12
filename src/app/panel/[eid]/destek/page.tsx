import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Card, Empty, PageHeader, inputCls } from "@/components/ui";
import { fmtDateTime } from "@/lib/phase";
import { updateSupportAction } from "@/app/actions/team";

const SUP = { OPEN: ["Açık", "warn"], IN_PROGRESS: ["İnceleniyor", "brand"], RESOLVED: ["Çözüldü", "ok"] } as const;
export default async function Support({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  await requirePanel(eid, "INSTRUCTOR", "ASSISTANT");
  const items = await db.supportRequest.findMany({ where: { team: { eventId: eid } }, include: { team: { select: { name: true } } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }] });
  return (
    <div className="space-y-4">
      <PageHeader title="Destek talepleri" subtitle="Takımların eğitmen ve yardımcı eğitmenlerden destek talepleri." />
      {!items.length && <Empty title="Destek talebi yok" />}
      {items.map((s) => (
        <Card key={s.id} title={<span>{s.team.name}: {s.title}</span>} action={<Badge tone={SUP[s.status][1]}>{SUP[s.status][0]}</Badge>}>
          <p className="whitespace-pre-line text-sm text-muted">{s.body}</p>
          <p className="mt-1 text-xs text-muted">{fmtDateTime(s.createdAt)}</p>
          <ActionForm action={updateSupportAction} className="mt-3 flex flex-wrap gap-2 space-y-0">
            <input type="hidden" name="supportId" value={s.id} />
            <input name="response" defaultValue={s.response ?? ""} placeholder="Yanıt / not" aria-label="Yanıt" className={`${inputCls} flex-1`} maxLength={4000} />
            <select name="status" defaultValue={s.status} aria-label="Durum" className={`${inputCls} w-40`}>{Object.entries(SUP).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select>
            <Submit variant="secondary">Güncelle</Submit>
          </ActionForm>
        </Card>
      ))}
    </div>
  );
}
