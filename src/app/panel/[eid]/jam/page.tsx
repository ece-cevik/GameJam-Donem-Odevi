import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { readJamTheme } from "@/server/services/games";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader, Table, Td } from "@/components/ui";
import { fmtDateTime } from "@/lib/phase";
import { extendJamAction, publishGameAction, setJamThemeAction } from "@/app/actions/jam";

export default async function JamAdmin({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, event } = await requirePanel(eid);
  const [jam, teams] = await Promise.all([
    readJamTheme(actor, eid),
    db.team.findMany({ where: { eventId: eid }, orderBy: { name: "asc" }, include: { _count: { select: { tasks: true, devlogs: true, support: { where: { status: { not: "RESOLVED" } } } } }, tasks: { select: { status: true } }, game: { include: { versions: { orderBy: { versionNo: "desc" }, take: 1 }, finalVersion: true } } } }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Game Jam yönetimi" subtitle={`Jam: ${fmtDateTime(event.jamStart)} – ${fmtDateTime(event.jamEnd)}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Yarışma teması">
          <p className="mb-3 text-sm text-muted">Tema {fmtDateTime(event.themeRevealAt)} tarihinde otomatik açıklanır. Öncesinde organizatörler dışında hiçbir kullanıcı ve API isteği temayı okuyamaz.</p>
          <ActionForm action={setJamThemeAction}>
            <input type="hidden" name="eventId" value={eid} />
            <Field name="theme" label="Tema" required defaultValue={jam.theme ?? ""} maxLength={200} />
            <Submit>Kaydet</Submit>
          </ActionForm>
          <div className="mt-2">{jam.revealed ? <Badge tone="ok">Açıklandı</Badge> : <Badge tone="warn">Gizli</Badge>}</div>
        </Card>
        <Card title="Süre uzatma">
          <p className="mb-3 text-sm text-muted">Mevcut teslim son tarihi: <b className="text-fg">{fmtDateTime(event.jamEnd)}</b></p>
          <ActionForm action={extendJamAction}>
            <input type="hidden" name="eventId" value={eid} />
            <Field name="minutes" label="Uzatma (dakika)" type="number" min={5} max={2880} required defaultValue={30} />
            <ConfirmButton variant="primary" message="Teslim son tarihi tüm takımlar için uzatılacak.">Süreyi uzat</ConfirmButton>
          </ActionForm>
        </Card>
      </div>
      <Card title="Geliştirme ve teslim durumu">
        <Table head={["Takım", "Görevler", "Devlog", "Açık destek", "Son sürüm", "Jüri sürümü", "Yayın"]} empty={!teams.length}>
          {teams.map((t) => {
            const done = t.tasks.filter((x) => x.status === "DONE").length;
            return (
              <tr key={t.id}>
                <Td className="font-medium">{t.name}{t.githubRepo && <a href={t.githubRepo} target="_blank" rel="noopener noreferrer nofollow" className="ml-2 text-xs text-brand">repo ↗</a>}</Td>
                <Td className="tabular-nums">{done}/{t._count.tasks}</Td>
                <Td className="tabular-nums">{t._count.devlogs}</Td>
                <Td>{t._count.support ? <Badge tone="warn">{t._count.support}</Badge> : "—"}</Td>
                <Td>{t.game?.versions[0] ? <Link href={`/oyunlar/${t.game.slug}?v=${t.game.versions[0].id}`} className="text-brand">v{t.game.versions[0].versionNo} · {fmtDateTime(t.game.versions[0].createdAt)}</Link> : <Badge tone="danger">Teslim yok</Badge>}</Td>
                <Td>{t.game?.finalVersion ? <Badge tone="ok">v{t.game.finalVersion.versionNo}</Badge> : "—"}</Td>
                <Td>{t.game && (
                  <ActionForm action={publishGameAction} className="space-y-0"><input type="hidden" name="gameId" value={t.game.id} /><input type="hidden" name="publish" value={String(!t.game.publishedAt)} />
                    <Submit variant={t.game.publishedAt ? "secondary" : "primary"}>{t.game.publishedAt ? "Yayından kaldır" : "Onayla & yayınla"}</Submit>
                  </ActionForm>
                )}</Td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}
