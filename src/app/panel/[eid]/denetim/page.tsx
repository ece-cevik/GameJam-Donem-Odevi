import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { PageHeader, Table, Td } from "@/components/ui";
import { fmtDateTime } from "@/lib/phase";

export default async function Audit({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  await requirePanel(eid);
  const logs = await db.auditLog.findMany({ where: { eventId: eid }, orderBy: { createdAt: "desc" }, take: 300, include: { actor: { select: { name: true } } } });
  return (
    <div className="space-y-6">
      <PageHeader title="Denetim kayıtları" subtitle="Kritik işlemler (kabul/ret, hakediş düzeltme, takım değişikliği, rol, dışa aktarma…) kim-ne-zaman bilgisiyle saklanır. Kayıtlarda parola/token tutulmaz." />
      <Table head={["Zaman", "Kişi", "İşlem", "Kayıt", "Ayrıntı"]} empty={!logs.length}>
        {logs.map((l) => <tr key={l.id}><Td className="whitespace-nowrap text-muted">{fmtDateTime(l.createdAt)}</Td><Td>{l.actor?.name ?? "Sistem"}</Td><Td className="font-mono text-xs">{l.action}</Td><Td className="text-xs text-muted">{l.entityType}</Td><Td className="max-w-md truncate font-mono text-xs text-muted">{l.meta ? JSON.stringify(l.meta) : ""}</Td></tr>)}
      </Table>
    </div>
  );
}
