import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { teamCreativeInputs } from "@/server/services/teams";
import { readJamTheme } from "@/server/services/games";
import { ActionForm, Field, Submit } from "@/components/form";
import { Check } from "@/components/check";
import { Badge, Card, Empty, PageHeader, inputCls } from "@/components/ui";
import { Countdown } from "@/components/client";
import { parseEventConfig } from "@/lib/event-config";
import { CATEGORY_LABEL, fmtDateTime } from "@/lib/phase";
import { addTaskAction, devlogAction, finalizeAction, submitGameAction, supportAction, taskStatusAction, teamProfileAction } from "@/app/actions/team";

const TASK = { TODO: "Yapılacak", DOING: "Yapılıyor", DONE: "Bitti" } as const;
const SUP = { OPEN: ["Açık", "warn"], IN_PROGRESS: ["İnceleniyor", "brand"], RESOLVED: ["Çözüldü", "ok"] } as const;

export default async function MyTeam({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, event } = await requirePanel(eid, "PARTICIPANT");
  const membership = await db.teamMember.findUnique({ where: { eventId_userId: { eventId: eid, userId: actor.id } } });
  if (!membership) return <div><PageHeader title="Takımım" /><Empty title="Henüz bir takıma atanmadınız">Takımlar organizatörler tarafından oluşturulduğunda burada görünecek.</Empty></div>;
  const team = await db.team.findUniqueOrThrow({
    where: { id: membership.teamId },
    include: {
      members: { include: { user: { select: { id: true, name: true } } } },
      tasks: { orderBy: { createdAt: "asc" } },
      devlogs: { orderBy: { createdAt: "desc" }, take: 10 },
      support: { orderBy: { createdAt: "desc" } },
      game: { include: { versions: { orderBy: { versionNo: "desc" } } } },
    },
  });
  const [inputs, jam] = await Promise.all([teamCreativeInputs(actor, team.id), readJamTheme(actor, eid)]);
  const cfg = parseEventConfig(event.config);
  const now = new Date();
  const canSubmit = now >= event.jamStart && now <= event.jamEnd;
  const last = team.game?.versions[0];
  const nameOf = (id: string | null) => team.members.find((m) => m.userId === id)?.user.name ?? "—";
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Takım çalışma alanı" title={team.name} subtitle={team.members.map((m) => `${m.user.name} (${CATEGORY_LABEL[m.category]})`).join(" · ")} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Tema">{jam.revealed ? <p className="text-2xl font-bold text-gradient">{jam.theme}</p> : <Countdown to={jam.revealAt.toISOString()} label="Tema açıklanıyor" />}</Card>
        <Card title="Teslim">{canSubmit ? <Countdown to={event.jamEnd.toISOString()} label="Son teslime" /> : now > event.jamEnd ? <p className="text-sm">Teslim süresi doldu ({fmtDateTime(event.jamEnd)}).</p> : <p className="text-sm text-muted">Jam {fmtDateTime(event.jamStart)} tarihinde başlıyor.</p>}</Card>
        <Card title="Takımın yaratıcı girdileri">
          <ul className="space-y-2 text-sm">
            {inputs.map((i) => {
              const v = i.values as Record<string, string>;
              return (
                <li key={i.id}><b>{i.user.name}</b>
                  <div className="mt-1 flex flex-wrap items-center gap-1">{cfg.creativeInputs.map((c) => c.type === "color" ? <span key={c.key} title={v[c.key]} className="size-5 rounded border border-line" style={{ background: /^#[0-9a-f]{6}$/i.test(v[c.key] ?? "") ? v[c.key] : undefined }} /> : <Badge key={c.key}>{v[c.key]}</Badge>)}</div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card title="Oyun teslimi (sürümlü)">
        {team.game && (
          <div className="mb-6">
            <div className="mb-2 text-sm">Kalıcı sayfa: <Link href={`/oyunlar/${team.game.slug}`} className="text-brand">/oyunlar/{team.game.slug}</Link> {team.game.publishedAt ? <Badge tone="ok">Yayında</Badge> : <Badge>Organizatör onayı bekliyor</Badge>}</div>
            <ul className="divide-y divide-line rounded-none border border-line text-sm">
              {team.game.versions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span>v{v.versionNo} · {v.title} · {fmtDateTime(v.createdAt)} · {nameOf(v.submittedById)} {v.html5Entry && <Badge>HTML5</Badge>}</span>
                  <span className="flex items-center gap-2">
                    <Link href={`/oyunlar/${team.game!.slug}?v=${v.id}`} className="text-brand">Görüntüle</Link>
                    {team.game!.finalVersionId === v.id ? <Badge tone="ok">Jüri sürümü</Badge> : canSubmit && <ActionForm action={finalizeAction} className="space-y-0"><input type="hidden" name="versionId" value={v.id} /><Submit variant="secondary">Jüri sürümü yap</Submit></ActionForm>}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">Son tarihe kadar kesinleştirmezseniz en son sürüm otomatik olarak jüriye sunulur.</p>
          </div>
        )}
        {canSubmit ? (
          <ActionForm action={submitGameAction}>
            <input type="hidden" name="teamId" value={team.id} />
            <div className="grid gap-4 md:grid-cols-3">
              <Field name="title" label="Oyun adı" required defaultValue={last?.title ?? ""} />
              <Field name="genre" label="Tür" required defaultValue={last?.genre ?? ""} placeholder="Platform, bulmaca…" />
              <Field name="engine" label="Motor" required defaultValue={last?.engine ?? ""} placeholder="Godot, Unity, Phaser…" />
            </div>
            <Field name="description" label="Açıklama" as="textarea" required defaultValue={last?.description ?? ""} />
            <Field name="instructions" label="Oynanış talimatları" as="textarea" rows={3} required defaultValue={last?.instructions ?? ""} />
            <div className="grid gap-4 md:grid-cols-2">
              <Field name="technologies" label="Teknolojiler" defaultValue={last?.technologies ?? ""} />
              <Field name="sourceUrl" label="Kaynak kod / GitHub" type="url" defaultValue={last?.sourceUrl ?? team.githubRepo ?? ""} />
              <Field name="videoUrl" label="Tanıtım videosu (YouTube)" type="url" defaultValue={last?.videoUrl ?? ""} />
              <Field name="downloadUrl" label="İndirme bağlantısı" type="url" defaultValue={last?.downloadUrl ?? ""} />
              <Field name="cover" label="Kapak görseli" type="file" accept="image/png,image/jpeg,image/webp" hint={last?.coverFileId ? "Boş bırakırsanız önceki kapak kullanılır." : undefined} />
              <Field name="screenshots" label="Ekran görüntüleri (en fazla 6)" type="file" accept="image/png,image/jpeg,image/webp" multiple />
              <Field name="build" label="Oyun dosyası (ZIP, en fazla 100 MB)" type="file" accept="application/zip" hint="HTML5 oyunlar için ZIP içinde index.html olmalı." />
              <div className="pt-7"><Check name="html5" label="Tarayıcıda oynanabilir HTML5 oyun" defaultChecked={!!last?.html5Entry} /></div>
            </div>
            <fieldset className="grid gap-3 md:grid-cols-3"><legend className="mb-1 text-sm font-medium">Üyeler ve görevleri</legend>
              {team.members.map((m) => <Field key={m.userId} name={`role.${m.userId}`} label={m.user.name} defaultValue={((last?.memberRoles ?? {}) as Record<string, string>)[m.userId] ?? ""} placeholder="Ör. oynanış programlama" maxLength={100} />)}
            </fieldset>
            <Submit>Yeni sürümü teslim et</Submit>
          </ActionForm>
        ) : <p className="text-sm text-muted">Teslim formu yalnızca Game Jam süresince açıktır; süre bittikten sonra değişiklik yapılamaz.</p>}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Görevler">
          <div className="grid gap-3 sm:grid-cols-3">
            {(Object.keys(TASK) as (keyof typeof TASK)[]).map((st) => (
              <div key={st}>
                <div className="mb-2 text-xs uppercase tracking-wider text-muted">{TASK[st]}</div>
                <ul className="space-y-2">
                  {team.tasks.filter((t) => t.status === st).map((t) => (
                    <li key={t.id} className="rounded-none border border-line p-2 text-sm">
                      <div>{t.title}</div><div className="text-xs text-muted">{nameOf(t.assigneeId)}</div>
                      <ActionForm action={taskStatusAction} className="mt-1 flex gap-1 space-y-0"><input type="hidden" name="taskId" value={t.id} />
                        {(Object.keys(TASK) as (keyof typeof TASK)[]).filter((x) => x !== st).map((x) => <button key={x} name="status" value={x} className="rounded bg-fg/5 px-1.5 text-[11px] hover:bg-brand/20">→ {TASK[x]}</button>)}
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <ActionForm action={addTaskAction} resetOnSuccess className="mt-4 flex flex-wrap gap-2 space-y-0">
            <input type="hidden" name="teamId" value={team.id} />
            <input name="title" required placeholder="Yeni görev" aria-label="Görev" className={`${inputCls} flex-1`} maxLength={200} />
            <select name="assigneeId" aria-label="Atanan" className={`${inputCls} w-40`}><option value="">Atanmamış</option>{team.members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</select>
            <Submit variant="secondary">Ekle</Submit>
          </ActionForm>
        </Card>
        <Card title="Takım profili">
          <ActionForm action={teamProfileAction}>
            <input type="hidden" name="teamId" value={team.id} />
            <Field name="name" label="Takım adı" required defaultValue={team.name} maxLength={50} />
            <Field name="bio" label="Takım hakkında" as="textarea" rows={2} defaultValue={team.bio ?? ""} />
            <Field name="githubRepo" label="GitHub deposu" type="url" defaultValue={team.githubRepo ?? ""} placeholder="https://github.com/kullanici/depo" />
            <Field name="logo" label="Logo" type="file" accept="image/png,image/jpeg,image/webp" />
            <Submit variant="secondary">Kaydet</Submit>
          </ActionForm>
        </Card>
        <Card title="Devlog">
          <ActionForm action={devlogAction} resetOnSuccess>
            <input type="hidden" name="teamId" value={team.id} />
            <Field name="title" label="Başlık" required />
            <Field name="body" label="Bugün neler yaptık?" as="textarea" required rows={3} />
            <Submit variant="secondary">Yayınla</Submit>
          </ActionForm>
          <ul className="mt-4 space-y-3">{team.devlogs.map((d) => <li key={d.id} className="border-l-2 border-brand pl-3 text-sm"><div className="font-medium">{d.title}</div><div className="text-xs text-muted">{nameOf(d.authorId)} · {fmtDateTime(d.createdAt)}</div><p className="mt-1 whitespace-pre-line text-muted">{d.body}</p></li>)}</ul>
        </Card>
        <Card title="Eğitmen desteği">
          <ActionForm action={supportAction} resetOnSuccess>
            <input type="hidden" name="teamId" value={team.id} />
            <Field name="title" label="Konu" required />
            <Field name="body" label="Ayrıntı" as="textarea" required rows={2} />
            <Submit variant="secondary">Destek iste</Submit>
          </ActionForm>
          <ul className="mt-4 space-y-2 text-sm">{team.support.map((s) => <li key={s.id} className="rounded-none border border-line p-2"><div className="flex justify-between"><span className="font-medium">{s.title}</span><Badge tone={SUP[s.status][1]}>{SUP[s.status][0]}</Badge></div>{s.response && <p className="mt-1 text-muted">↳ {s.response}</p>}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
