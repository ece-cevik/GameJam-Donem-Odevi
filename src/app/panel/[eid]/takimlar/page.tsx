import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader, Table, Td, inputCls } from "@/components/ui";
import { parseEventConfig } from "@/lib/event-config";
import { CATEGORY_LABEL, fmtDateTime } from "@/lib/phase";
import type { TeamPlan } from "@/lib/team-builder";
import { addToTeamAction, commitTeamsAction, moveMemberAction, previewTeamsAction, removeParticipantAction } from "@/app/actions/team";

export default async function TeamsAdmin({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { event } = await requirePanel(eid);
  const rules = parseEventConfig(event.config).teams;
  const [confirmed, teams, gens, changes] = await Promise.all([
    db.application.findMany({ where: { eventId: eid, status: "CONFIRMED" }, select: { userId: true, fullName: true, category: true } }),
    db.team.findMany({ where: { eventId: eid }, orderBy: { name: "asc" }, include: { members: { include: { user: { select: { id: true, name: true } } } }, game: { select: { id: true } } } }),
    db.teamGeneration.findMany({ where: { eventId: eid }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.teamChange.findMany({ where: { team: { eventId: eid } }, orderBy: { createdAt: "desc" }, take: 20, include: { team: { select: { name: true } } } }),
  ]);
  const progs = confirmed.filter((c) => c.category === "PROGRAMMER").length;
  const des = confirmed.filter((c) => c.category === "DESIGNER").length;
  const needP = rules.teamCount * rules.programmersPerTeam;
  const needD = rules.teamCount * rules.designersPerTeam;
  const preview = gens.find((g) => !g.committedAt);
  const plan = preview?.preview as unknown as TeamPlan | undefined;
  const assigned = new Set(teams.flatMap((t) => t.members.map((m) => m.userId)));
  const unassigned = confirmed.filter((c) => !assigned.has(c.userId));
  return (
    <div className="space-y-6">
      <PageHeader title="Takım oluşturma" subtitle={`Kural: ${rules.teamCount} takım × (${rules.programmersPerTeam} yazılımcı + ${rules.designersPerTeam} tasarımcı). Ayarlardan değiştirilebilir.`} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="glass rounded-none p-4"><div className="text-xs text-muted">Onaylı yazılımcı</div><div className={`text-2xl font-semibold ${progs < needP ? "text-danger" : ""}`}>{progs}/{needP}</div></div>
        <div className="glass rounded-none p-4"><div className="text-xs text-muted">Onaylı tasarımcı</div><div className={`text-2xl font-semibold ${des < needD ? "text-danger" : ""}`}>{des}/{needD}</div></div>
        <div className="glass rounded-none p-4"><div className="text-xs text-muted">Mevcut takım</div><div className="text-2xl font-semibold">{teams.length}</div></div>
      </div>
      <Card title="Dengeli ve rastgele atama">
        <p className="mb-3 text-sm text-muted">Adaylar seçim puanlarına göre &ldquo;yılan&rdquo; yöntemiyle dağıtılır; eşit puanlılar arasında rastgelelik vardır. Kontenjan yetersizse hiçbir takım oluşturulmaz.</p>
        <ActionForm action={previewTeamsAction}><input type="hidden" name="eventId" value={eid} /><Submit>{preview ? "Yeniden oluştur (yeni ön izleme)" : "Ön izleme oluştur"}</Submit></ActionForm>
        {plan && preview && (
          <div className="mt-6">
            <h3 className="mb-3 text-sm font-semibold">Ön izleme · {fmtDateTime(preview.createdAt)}</h3>
            {plan.warnings.map((w) => <p key={w} className="mb-2 text-sm text-warn">⚠ {w}</p>)}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {plan.teams.map((t) => (
                <div key={t.name} className="rounded-none border border-line p-3">
                  <div className="flex justify-between text-sm font-medium"><span>{t.name}</span><span className="text-muted tabular-nums">Σ {Math.round(t.members.reduce((s, m) => s + m.score, 0))}</span></div>
                  <ul className="mt-2 text-sm">{t.members.map((m) => <li key={m.userId}>{m.name} <span className="text-xs text-muted">{CATEGORY_LABEL[m.category]}</span></li>)}</ul>
                </div>
              ))}
            </div>
            <ActionForm action={commitTeamsAction} className="mt-4 flex flex-wrap items-end gap-2 space-y-0">
              <input type="hidden" name="eventId" value={eid} /><input type="hidden" name="generationId" value={preview.id} />
              {teams.length > 0 && <Field name="reason" label="Yeniden oluşturma gerekçesi" required />}
              <ConfirmButton variant="primary" message={teams.length ? "Mevcut takımlar silinip bu ön izleme uygulanacak." : "Takımlar oluşturulacak ve katılımcılara görünür olacak."}>Ön izlemeyi uygula</ConfirmButton>
            </ActionForm>
          </div>
        )}
      </Card>
      {teams.length > 0 && (
        <Card title="Takımlar ve manuel değişiklik">
          <div className="grid gap-3 md:grid-cols-2">
            {teams.map((t) => (
              <div key={t.id} className="rounded-none border border-line p-3">
                <div className="mb-2 flex items-center justify-between"><span className="font-medium">{t.name}</span>{t.game && <Badge tone="ok">Teslim var</Badge>}</div>
                <ul className="space-y-2 text-sm">
                  {t.members.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>{m.user.name} <span className="text-xs text-muted">{CATEGORY_LABEL[m.category]}</span></span>
                      <span className="flex gap-1">
                        <details><summary className="cursor-pointer text-xs text-brand">Taşı</summary>
                          <ActionForm action={moveMemberAction} className="mt-1 flex gap-1 space-y-0">
                            <input type="hidden" name="eventId" value={eid} /><input type="hidden" name="userId" value={m.userId} />
                            <select name="toTeamId" aria-label="Hedef takım" className={`${inputCls} h-8 py-0`}>{teams.filter((x) => x.id !== t.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                            <input name="reason" required placeholder="Gerekçe" aria-label="Gerekçe" className={`${inputCls} h-8 w-28 py-0`} /><Submit variant="secondary">Taşı</Submit>
                          </ActionForm>
                        </details>
                        <details><summary className="cursor-pointer text-xs text-danger">Ayrıldı</summary>
                          <ActionForm action={removeParticipantAction} className="mt-1 flex gap-1 space-y-0">
                            <input type="hidden" name="eventId" value={eid} /><input type="hidden" name="userId" value={m.userId} />
                            <input name="reason" required placeholder="Gerekçe" aria-label="Gerekçe" className={`${inputCls} h-8 w-32 py-0`} />
                            <ConfirmButton message="Katılımcının takım üyeliği ve katılımcı yetkileri kaldırılacak.">Onayla</ConfirmButton>
                          </ActionForm>
                        </details>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {unassigned.length > 0 && (
            <ActionForm action={addToTeamAction} className="mt-4 flex flex-wrap items-end gap-2 space-y-0">
              <input type="hidden" name="eventId" value={eid} />
              <Field name="userId" label="Takımsız katılımcı" as="select" required options={unassigned.map((u) => ({ value: u.userId, label: `${u.fullName} (${CATEGORY_LABEL[u.category]})` }))} />
              <Field name="teamId" label="Takım" as="select" required options={teams.map((t) => ({ value: t.id, label: t.name }))} />
              <Field name="reason" label="Gerekçe" required />
              <Submit>Ekle</Submit>
            </ActionForm>
          )}
        </Card>
      )}
      <Card title="Oluşturma ve değişiklik geçmişi">
        <Table head={["Zaman", "Takım", "İşlem", "Gerekçe"]} empty={!changes.length}>
          {changes.map((c) => <tr key={c.id}><Td className="text-muted">{fmtDateTime(c.createdAt)}</Td><Td>{c.team.name}</Td><Td>{c.action}</Td><Td>{c.reason}</Td></tr>)}
        </Table>
      </Card>
    </div>
  );
}
