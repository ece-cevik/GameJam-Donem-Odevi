import { requirePanel } from "@/server/panel";
import { visibleAnnouncements } from "@/server/services/comms";
import { ActionForm, Field, Submit } from "@/components/form";
import { Check } from "@/components/check";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { fmtDateTime, ROLE_LABEL } from "@/lib/phase";
import { announcementAction, readAnnouncementAction } from "@/app/actions/misc";

export default async function Announcements({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, isOrg } = await requirePanel(eid, "PARTICIPANT", "INSTRUCTOR", "ASSISTANT", "JURY");
  const list = await visibleAnnouncements(actor, eid);
  const now = new Date();
  return (
    <div className="space-y-6">
      <PageHeader title="Duyurular" />
      {isOrg && (
        <Card title="Yeni duyuru">
          <ActionForm action={announcementAction} resetOnSuccess>
            <input type="hidden" name="eventId" value={eid} />
            <Field name="title" label="Başlık" required maxLength={150} />
            <Field name="body" label="Metin" as="textarea" required />
            <div className="grid gap-4 md:grid-cols-3">
              <div><span className="mb-1 block text-sm font-medium">Hedef roller (boş = herkes)</span>{(Object.keys(ROLE_LABEL) as (keyof typeof ROLE_LABEL)[]).map((r) => <label key={r} className="flex items-center gap-2 text-sm"><input type="checkbox" name="audience" value={r} /> {ROLE_LABEL[r]}</label>)}</div>
              <Field name="publishAt" label="Planlanmış yayın (ops.)" type="datetime-local" />
              <div className="pt-7"><Check name="sendEmail" label="E-posta olarak da gönder" /></div>
            </div>
            <Submit>Yayınla / planla</Submit>
          </ActionForm>
        </Card>
      )}
      {!list.length && <Empty title="Duyuru yok" />}
      {list.map((a) => {
        const read = "reads" in a && Array.isArray(a.reads) && a.reads.length > 0;
        return (
          <Card key={a.id} title={a.title} action={<div className="flex gap-1">{a.publishAt > now && <Badge tone="warn">Planlandı: {fmtDateTime(a.publishAt)}</Badge>}{a.audience.map((r) => <Badge key={r}>{ROLE_LABEL[r]}</Badge>)}{read && <Badge tone="ok">Okundu</Badge>}</div>}>
            <p className="whitespace-pre-line text-sm text-muted">{a.body}</p>
            <div className="mt-2 flex items-center justify-between text-xs text-muted"><span>{fmtDateTime(a.publishAt)}</span>
              {!read && a.publishAt <= now && <ActionForm action={readAnnouncementAction} className="space-y-0"><input type="hidden" name="id" value={a.id} /><button className="text-brand">Okundu işaretle</button></ActionForm>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
