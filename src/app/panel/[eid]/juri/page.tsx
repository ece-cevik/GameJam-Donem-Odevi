import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { juryProgress } from "@/server/services/games";
import { ActionForm, Field, Submit } from "@/components/form";
import { CriteriaRows } from "@/components/criteria-editor";
import { Badge, Card, Empty, PageHeader, Table, Td } from "@/components/ui";
import { evaluationAction, juryCriteriaAction } from "@/app/actions/jam";

export default async function Jury({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, isOrg, roles } = await requirePanel(eid, "JURY");
  const isJury = roles.has("JURY");
  const [criteria, games] = await Promise.all([
    db.juryCriterion.findMany({ where: { eventId: eid }, orderBy: { order: "asc" } }),
    db.game.findMany({ where: { eventId: eid, finalVersionId: { not: null } }, include: { finalVersion: true, team: { select: { name: true } }, evaluations: { where: { juryId: actor.id } } }, orderBy: { createdAt: "asc" } }),
  ]);
  const progress = isOrg ? await juryProgress(actor, eid) : [];
  return (
    <div className="space-y-6">
      <PageHeader title="Jüri değerlendirmesi" subtitle="Her jüri üyesi bağımsız değerlendirir; taslak kaydedilebilir, onaylanan değerlendirme kilitlenir ve değiştirilemez." />
      {isOrg && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Kriterler, puan aralıkları ve ağırlıklar">
            <ActionForm action={juryCriteriaAction}>
              <input type="hidden" name="eventId" value={eid} />
              <CriteriaRows rows={criteria} withMin />
              <p className="text-xs text-muted">Ağırlık toplamı tam 100 olmalı; hatalı ağırlıklar reddedilir. Onaylı değerlendirme varken değiştirilemez.</p>
              <Submit>Kaydet</Submit>
            </ActionForm>
          </Card>
          <Card title="Eksik değerlendirme takibi">
            <Table head={["Jüri", "Onaylı", "Taslak", "Toplam"]} empty={!progress.length}>
              {progress.map((p) => <tr key={p.user.id}><Td>{p.user.name}</Td><Td>{p.submitted}</Td><Td>{p.drafts}</Td><Td>{p.submitted < p.total ? <Badge tone="warn">{p.total - p.submitted} eksik</Badge> : <Badge tone="ok">Tamam</Badge>}</Td></tr>)}
            </Table>
          </Card>
        </div>
      )}
      {isJury && (
        <div className="space-y-4">
          {!games.length && <Empty title="Değerlendirilecek oyun yok">Jüri sürümleri son tarihten sonra burada görünür.</Empty>}
          {games.map((g) => {
            const ev = g.evaluations[0];
            const sc = (ev?.scores ?? {}) as Record<string, number>;
            const locked = ev?.status === "SUBMITTED";
            return (
              <Card key={g.id} title={<span>{g.finalVersion?.title} <span className="text-sm font-normal text-muted">· {g.team.name}</span></span>} action={locked ? <Badge tone="ok">Onaylandı · {Number(ev!.weighted).toFixed(2)}</Badge> : ev ? <Badge tone="warn">Taslak</Badge> : <Badge>Bekliyor</Badge>}>
                <Link href={`/oyunlar/${g.slug}?v=${g.finalVersionId}`} className="text-sm text-brand" target="_blank">Oyunu aç / oyna ↗</Link>
                <ActionForm action={evaluationAction} className="mt-3">
                  <input type="hidden" name="gameId" value={g.id} />
                  <fieldset disabled={locked} className="grid gap-3 md:grid-cols-3">
                    {criteria.map((c) => <Field key={c.id} name={`c.${c.id}`} label={`${c.name} (${c.minScore}-${c.maxScore}, %${c.weight})`} type="number" min={c.minScore} max={c.maxScore} step={1} defaultValue={sc[c.id] ?? ""} />)}
                  </fieldset>
                  <fieldset disabled={locked}><Field name="feedback" label="Yazılı geri bildirim" as="textarea" rows={2} defaultValue={ev?.feedback ?? ""} maxLength={5000} /></fieldset>
                  {!locked && <div className="flex gap-2"><Submit name="intent" value="draft" variant="secondary">Taslak kaydet</Submit><Submit name="intent" value="submit">Onayla (kilitlenir)</Submit></div>}
                </ActionForm>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
