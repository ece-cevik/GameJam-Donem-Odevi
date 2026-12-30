import { db } from "@/server/db";
import { loadPanel } from "@/server/panel";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Badge, Card, Empty, PageHeader, Table, Td, inputCls } from "@/components/ui";
import { fmtDate } from "@/lib/phase";
import { certTemplateAction, issueCertsAction, revokeCertAction } from "@/app/actions/misc";

const TYPES = { PARTICIPANT: "Katılımcı", INSTRUCTOR: "Eğitmen", ASSISTANT: "Yardımcı eğitmen", JURY: "Jüri", AWARD: "Ödül" } as const;
export default async function Certificates({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, isOrg } = await loadPanel(eid);
  const mine = await db.certificate.findMany({ where: { eventId: eid, userId: actor.id }, orderBy: { issuedAt: "desc" } });
  const all = isOrg ? await db.certificate.findMany({ where: { eventId: eid }, include: { user: { select: { name: true } } }, orderBy: { issuedAt: "desc" } }) : [];
  const tpls = isOrg ? await db.certificateTemplate.findMany({ where: { eventId: eid } }) : [];
  return (
    <div className="space-y-6">
      <PageHeader title="Belgeler" subtitle="Her belgenin benzersiz numarası ve QR kodu vardır; herkes /belge-dogrula sayfasından doğrulayabilir." />
      <Card title="Belgelerim">
        {!mine.length ? <Empty title="Henüz belgeniz yok" /> : (
          <ul className="space-y-2">{mine.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{c.title} <span className="font-mono text-xs text-muted">{c.serial}</span> {c.revokedAt && <Badge tone="danger">İptal</Badge>}</span><a href={`/api/sertifika/${c.id}`} className="text-brand">PDF indir</a></li>)}</ul>
        )}
      </Card>
      {isOrg && (
        <>
          <Card title="Otomatik belge tanımlama">
            <p className="mb-3 text-sm text-muted">Devam ve teslim koşullarını sağlayan katılımcılara, eğitmen/yardımcı/jüri üyelerine ve ödül kazanan takım üyelerine belge düzenlenir. Mevcut belgeler tekrar oluşturulmaz.</p>
            <ActionForm action={issueCertsAction}><input type="hidden" name="eventId" value={eid} /><Submit>Belgeleri düzenle</Submit></ActionForm>
          </Card>
          <Card title={`Düzenlenen belgeler (${all.length})`}>
            <Table head={["No", "Kişi", "Belge", "Tarih", "Durum", ""]} empty={!all.length}>
              {all.map((c) => (
                <tr key={c.id}><Td className="font-mono text-xs">{c.serial}</Td><Td>{c.user.name}</Td><Td>{c.title}</Td><Td>{fmtDate(c.issuedAt)}</Td>
                  <Td>{c.revokedAt ? <Badge tone="danger">İptal: {c.revokeReason}</Badge> : <Badge tone="ok">Geçerli</Badge>}</Td>
                  <Td><div className="flex gap-2"><a href={`/api/sertifika/${c.id}`} className="text-brand">PDF</a>{!c.revokedAt && (
                    <ActionForm action={revokeCertAction} className="flex gap-1 space-y-0"><input type="hidden" name="id" value={c.id} /><input name="reason" required placeholder="Gerekçe" aria-label="İptal gerekçesi" className={`${inputCls} h-8 w-28 py-0`} /><ConfirmButton message="Belge iptal edilecek ve doğrulamada geçersiz görünecek.">İptal</ConfirmButton></ActionForm>
                  )}</div></Td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Etkinlik bazlı şablonlar">
            <div className="grid gap-4 md:grid-cols-2">
              {(Object.keys(TYPES) as (keyof typeof TYPES)[]).map((t) => {
                const tpl = tpls.find((x) => x.type === t);
                return (
                  <ActionForm key={t} action={certTemplateAction} className="rounded-none border border-line p-3">
                    <input type="hidden" name="eventId" value={eid} /><input type="hidden" name="type" value={t} />
                    <div className="text-sm font-semibold">{TYPES[t]}</div>
                    <Field name="title" label="Başlık" required defaultValue={tpl?.title ?? ""} />
                    <Field name="body" label="Metin ({{name}}, {{event}}, {{year}}, {{award}})" as="textarea" rows={2} required defaultValue={tpl?.body ?? ""} />
                    <Submit variant="secondary">Kaydet</Submit>
                  </ActionForm>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
