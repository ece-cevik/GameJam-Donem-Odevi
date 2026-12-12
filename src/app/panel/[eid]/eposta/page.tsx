import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { ActionForm, Submit } from "@/components/form";
import { Badge, PageHeader, Table, Td } from "@/components/ui";
import { fmtDateTime } from "@/lib/phase";
import { retryEmailAction } from "@/app/actions/org";

export default async function Emails({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  await requirePanel(eid);
  const appIds = (await db.application.findMany({ where: { eventId: eid }, select: { id: true } })).map((a) => a.id);
  const mails = await db.emailOutbox.findMany({ where: { relatedType: "Application", relatedId: { in: appIds } }, orderBy: { createdAt: "desc" }, take: 200 });
  const tone = { SENT: "ok", PENDING: "warn", FAILED: "danger" } as const;
  return (
    <div className="space-y-6">
      <PageHeader title="E-posta gönderim durumu" subtitle="E-postalar kuyruktan arka planda gönderilir; başarısızlar üstel bekleme ile otomatik yeniden denenir, burada elle de tetiklenebilir." />
      <Table head={["Alıcı", "Konu", "Durum", "Deneme", "Hata", "Oluşturma", ""]} empty={!mails.length}>
        {mails.map((m) => (
          <tr key={m.id}><Td>{m.to}</Td><Td>{m.subject}</Td><Td><Badge tone={tone[m.status]}>{m.status}</Badge></Td><Td>{m.attempts}</Td><Td className="max-w-48 truncate text-xs text-danger">{m.lastError}</Td><Td className="text-muted">{fmtDateTime(m.createdAt)}</Td>
            <Td>{m.status !== "SENT" && <ActionForm action={retryEmailAction} className="space-y-0"><input type="hidden" name="id" value={m.id} /><Submit variant="secondary">Yeniden dene</Submit></ActionForm>}</Td></tr>
        ))}
      </Table>
    </div>
  );
}
