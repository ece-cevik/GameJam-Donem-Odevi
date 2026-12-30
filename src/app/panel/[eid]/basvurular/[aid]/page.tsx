import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader } from "@/components/ui";
import { APP_STATUS_LABEL, CATEGORY_LABEL, fmtDateTime } from "@/lib/phase";
import { parseEventConfig } from "@/lib/event-config";
import { decideAction, githubAction, reviewAction, verifyStudentAction } from "@/app/actions/org";

type Gh = { ok: boolean; error?: string; publicRepos?: number; followers?: number; stars?: number; languages?: [string, number][]; recent?: { name: string; language: string | null }[] };

export default async function ApplicationDetail({ params }: { params: Promise<{ eid: string; aid: string }> }) {
  const { eid, aid } = await params;
  const { actor, event } = await requirePanel(eid);
  const a = await db.application.findUnique({ where: { id: aid }, include: { department: { include: { faculty: true } }, reviews: { include: { reviewer: { select: { name: true } } } } } });
  if (!a || a.eventId !== eid) notFound(); // IDOR: başka etkinliğin başvurusu görüntülenemez
  const criteria = await db.selectionCriterion.findMany({ where: { eventId: eid }, orderBy: { order: "asc" } });
  const mine = a.reviews.find((r) => r.reviewerId === actor.id);
  const myScores = (mine?.scores ?? {}) as Record<string, number>;
  const history = await db.application.findMany({ where: { OR: [{ studentNo: a.studentNo }, { email: a.email }], NOT: { id: a.id } }, include: { event: { select: { name: true, year: true } } } });
  const cfg = parseEventConfig(event.config);
  const gh = a.githubData as Gh | null;
  const extra = a.extra as Record<string, string>;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href={`/panel/${eid}/basvurular`}>← Başvurular</Link>} title={a.fullName} subtitle={`${CATEGORY_LABEL[a.category]} · ${a.department.faculty.name} / ${a.department.name} · ${a.classYear}. sınıf · GNO ${Number(a.gpa).toFixed(2)}`} actions={<Badge tone="brand">{APP_STATUS_LABEL[a.status]}</Badge>} />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <Card title="Başvuru bilgileri">
            <dl className="grid grid-cols-[160px_1fr] gap-2 text-sm">
              <dt className="text-muted">Öğrenci no</dt><dd>{a.studentNo}</dd>
              <dt className="text-muted">E-posta</dt><dd>{a.email}</dd>
              <dt className="text-muted">Telefon</dt><dd>{a.phone}</dd>
              <dt className="text-muted">Portfolyo</dt><dd>{a.portfolio ? <a href={a.portfolio} target="_blank" rel="noopener noreferrer nofollow" className="text-brand break-all">{a.portfolio}</a> : "—"}</dd>
              <dt className="text-muted">Araçlar</dt><dd>{a.tools ?? "—"}</dd>
              <dt className="text-muted">Deneyim</dt><dd className="whitespace-pre-line">{a.experience ?? "—"}</dd>
              <dt className="text-muted">Motivasyon</dt><dd className="whitespace-pre-line">{a.motivation ?? "—"}</dd>
              {cfg.customFields.map((f) => <div key={f.key} className="contents"><dt className="text-muted">{f.label}</dt><dd>{extra[f.key] ?? "—"}</dd></div>)}
              <dt className="text-muted">Başvuru</dt><dd>{fmtDateTime(a.createdAt)} (güncelleme {fmtDateTime(a.updatedAt)})</dd>
            </dl>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a href={`/dosya/${a.transcriptFileId}`} className="inline-flex h-9 items-center rounded-none bg-brand/15 px-3 text-sm font-medium text-brand">📄 Transkripti indir</a>
              <ActionForm action={verifyStudentAction} className="space-y-0"><input type="hidden" name="applicationId" value={a.id} /><input type="hidden" name="verified" value={String(!a.studentVerified)} /><Submit variant="secondary">{a.studentVerified ? "Öğrenci doğrulamasını kaldır" : "Öğrenci durumunu doğrula"}</Submit></ActionForm>
            </div>
            <p className="mt-2 text-xs text-muted">OBS entegrasyonu yoktur: öğrenci durumu üniversite e-postası doğrulaması + transkriptin organizatörce incelenmesiyle teyit edilir.</p>
          </Card>
          <Card title="GitHub değerlendirmesi" action={a.github && <ActionForm action={githubAction} className="space-y-0"><input type="hidden" name="applicationId" value={a.id} /><Submit variant="secondary">GitHub verisini çek</Submit></ActionForm>}>
            {!a.github ? <p className="text-sm text-muted">GitHub belirtilmemiş.</p> : (
              <>
                <a href={`https://github.com/${a.github}`} target="_blank" rel="noopener noreferrer nofollow" className="text-brand">github.com/{a.github}</a>
                {gh?.ok ? (
                  <div className="mt-3 text-sm">
                    <p>{gh.publicRepos} depo · {gh.followers} takipçi · ⭐ {gh.stars}</p>
                    <div className="mt-2 flex flex-wrap gap-1">{gh.languages?.map(([l, c]) => <Badge key={l}>{l} ({c})</Badge>)}</div>
                    <ul className="mt-2 text-xs text-muted">{gh.recent?.map((r) => <li key={r.name}>{r.name} {r.language && `· ${r.language}`}</li>)}</ul>
                    <p className="mt-2 text-xs text-muted">Son güncelleme: {a.githubFetchedAt && fmtDateTime(a.githubFetchedAt)}</p>
                  </div>
                ) : gh ? <p className="mt-2 text-sm text-warn">{gh.error}</p> : null}
              </>
            )}
          </Card>
          {history.length > 0 && (
            <Card title="Önceki başvurular">
              <ul className="text-sm">{history.map((h) => <li key={h.id}>{h.event.name} ({h.event.year}) – <Badge tone={h.status === "REJECTED" ? "warn" : "default"}>{APP_STATUS_LABEL[h.status]}</Badge></li>)}</ul>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card title="Puanım (bağımsız)">
            {!criteria.length ? <p className="text-sm text-muted">Önce kriter tanımlayın.</p> : (
              <ActionForm action={reviewAction}>
                <input type="hidden" name="applicationId" value={a.id} />
                {criteria.map((c) => <Field key={c.id} name={`score.${c.id}`} label={`${c.name} (0-${c.maxScore}, %${c.weight})`} type="number" min={0} max={c.maxScore} step="0.5" required defaultValue={myScores[c.id] ?? ""} />)}
                <Field name="note" label="Özel not (yalnızca siz görürsünüz)" as="textarea" defaultValue={mine?.privateNote ?? ""} maxLength={2000} />
                <Submit>Puanı kaydet</Submit>
              </ActionForm>
            )}
            <div className="mt-4 border-t border-line pt-3 text-sm">
              <div className="text-muted">Tüm organizatör puanları ({a.reviews.length})</div>
              <ul>{a.reviews.map((r) => <li key={r.id} className="flex justify-between"><span>{r.reviewer.name}</span><span className="tabular-nums">{Number(r.total).toFixed(2)}</span></li>)}</ul>
            </div>
          </Card>
          <Card title="Karar">
            <ActionForm action={decideAction}>
              <input type="hidden" name="applicationId" value={a.id} />
              <Field name="reason" label="Gerekçe" as="textarea" rows={2} hint="Ret ve yedek için zorunlu; manuel kabul için önerilir." maxLength={500} />
              <div className="flex flex-wrap gap-2">
                <Submit name="decision" value="ACCEPT">Kabul et</Submit>
                <Submit name="decision" value="WAITLISTED" variant="secondary">Yedeğe al</Submit>
                <Submit name="decision" value="REJECTED" variant="danger">Reddet</Submit>
              </div>
            </ActionForm>
            {a.decisionReason && <p className="mt-3 text-xs text-muted">Son karar gerekçesi: {a.decisionReason}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
