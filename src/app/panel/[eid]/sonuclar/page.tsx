import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { computeResults } from "@/server/services/games";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader, Table, Td } from "@/components/ui";
import { fmtDateTime } from "@/lib/phase";
import { awardCategoryAction, publishAwardsAction, specialAwardAction } from "@/app/actions/jam";

const KIND = { JURY_RANK: "Jüri sıralaması (ilk 3)", PUBLIC_FAVORITE: "Halkın favorisi", SPECIAL: "Özel ödül" } as const;
export default async function Results({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { event } = await requirePanel(eid);
  const [results, cats] = await Promise.all([computeResults(eid), db.awardCategory.findMany({ where: { eventId: eid }, include: { awards: { include: { game: { include: { finalVersion: true, team: true } } }, orderBy: { rank: "asc" } } } })]);
  return (
    <div className="space-y-6">
      <PageHeader title="Sonuçlar ve ödüller" subtitle={`Sonuçlar ${fmtDateTime(event.resultsAt)} tarihinde herkese açılır. Eşitlikte: en yüksek ağırlıklı kriter ortalaması → onaylı jüri sayısı → daha erken teslim.`}
        actions={<><a href={`/api/disa-aktar/${eid}/results?format=xlsx`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">Excel</a></>} />
      <Card title="Nihai puan sıralaması">
        <Table head={["#", "Takım", "Oyun", "Jüri puanı", "Değerlendirme", "Halk oyu"]} empty={!results.length}>
          {results.map((r, i) => <tr key={r.game.id}><Td className="font-semibold">{i + 1}</Td><Td>{r.game.team.name}</Td><Td>{r.game.finalVersion?.title}</Td><Td className="tabular-nums font-medium">{r.score.toFixed(2)}</Td><Td>{r.evalCount}</Td><Td>{r.votes}</Td></tr>)}
        </Table>
        <ActionForm action={publishAwardsAction} className="mt-4"><input type="hidden" name="eventId" value={eid} /><ConfirmButton variant="primary" message="Ödüller mevcut sıralamaya göre (yeniden) hesaplanacak.">Ödülleri hesapla</ConfirmButton></ActionForm>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Ödül kategorileri">
          <ul className="space-y-3">
            {cats.map((c) => (
              <li key={c.id} className="rounded-none border border-line p-3 text-sm">
                <div className="flex justify-between"><b>{c.name}</b><Badge>{KIND[c.kind]}</Badge></div>
                {c.prize && <div className="text-xs text-muted">Ödül: {c.prize}</div>}
                <ul className="mt-2">{c.awards.map((a) => <li key={a.id}>{c.kind === "JURY_RANK" && `${a.rank}. `}{a.game.team.name} – {a.game.finalVersion?.title}</li>)}</ul>
                {c.kind === "SPECIAL" && (
                  <ActionForm action={specialAwardAction} className="mt-2 flex gap-2 space-y-0"><input type="hidden" name="categoryId" value={c.id} />
                    <Field name="gameId" label="Oyun" as="select" required options={results.map((r) => ({ value: r.game.id, label: `${r.game.team.name} – ${r.game.finalVersion?.title}` }))} /><div className="pt-6"><Submit variant="secondary">Ata</Submit></div>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Kategori ekle">
          <ActionForm action={awardCategoryAction} resetOnSuccess>
            <input type="hidden" name="eventId" value={eid} />
            <Field name="name" label="Ad" required />
            <Field name="kind" label="Tür" as="select" required options={Object.entries(KIND).map(([v, l]) => ({ value: v, label: l }))} />
            <Field name="prize" label="Ödül açıklaması" />
            <Submit>Ekle</Submit>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
