import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { missingCreativeInputs } from "@/server/services/teams";
import { ActionForm, Field, Submit } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { parseEventConfig } from "@/lib/event-config";
import { fmtDateTime } from "@/lib/phase";
import { saveCreativeAction } from "@/app/actions/team";

export default async function Creative({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, event, isOrg, roles } = await requirePanel(eid, "PARTICIPANT");
  const cfg = parseEventConfig(event.config);
  const mine = roles.has("PARTICIPANT") ? await db.creativeInput.findUnique({ where: { eventId_userId: { eventId: eid, userId: actor.id } } }) : null;
  const values = (mine?.values ?? {}) as Record<string, string>;
  const open = new Date() <= event.creativeDeadline;
  const missing = isOrg ? await missingCreativeInputs(actor, eid) : null;
  return (
    <div className="space-y-6">
      <PageHeader title="Yaratıcı girdiler" subtitle={`Son tarih: ${fmtDateTime(event.creativeDeadline)}. Girdilerin takımlar oluşturulana kadar kimseyle paylaşılmaz; sonra yalnızca takım arkadaşların görür.`} />
      {roles.has("PARTICIPANT") && (
        <Card title="Girdilerim">
          <ActionForm action={saveCreativeAction}>
            <input type="hidden" name="eventId" value={eid} />
            <div className="grid gap-4 md:grid-cols-2">
              {cfg.creativeInputs.map((c) => (
                <Field key={c.key} name={`ci.${c.key}`} label={c.label} required type={c.type === "color" ? "color" : "text"} defaultValue={values[c.key] ?? (c.type === "color" ? "#7c3aed" : "")} maxLength={c.type === "sentence" ? 200 : 40} className={c.type === "sentence" ? "md:col-span-2" : ""} />
              ))}
            </div>
            {open ? <Submit>{mine ? "Güncelle" : "Kaydet"}</Submit> : <p className="text-sm text-warn">Son tarih geçti; girdiler artık düzenlenemez.</p>}
          </ActionForm>
        </Card>
      )}
      {missing && (
        <Card title={`Eksik girdi takibi (${missing.total - missing.missing.length}/${missing.total} tamamlandı)`}>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">{missing.missing.map((u) => <li key={u.id}>{u.name} <span className="text-muted">{u.email}</span></li>)}</ul>
          {!missing.missing.length && <p className="text-sm text-ok">Tüm katılımcılar girdilerini tamamladı.</p>}
        </Card>
      )}
    </div>
  );
}
