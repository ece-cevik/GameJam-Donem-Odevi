import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader, Table, Td, inputCls } from "@/components/ui";
import { LiveQr } from "@/components/client";
import { fmtDateTime, toLocalInput } from "@/lib/phase";
import { addMaterialAction, answerQuestionAction, approveDurationAction, askQuestionAction, feedbackAction, setAttendanceAction, upsertTrainingAction } from "@/app/actions/training";

const STATUS = { PRESENT: "Var", LATE: "Geç", EXCUSED: "Mazeretli", ABSENT: "Devamsız" } as const;
const MAT = { NOTE: "Not", SLIDES: "Sunum", PDF: "PDF", CODE: "Kaynak kod", VIDEO: "Video", LINK: "Bağlantı" } as const;

export default async function TrainingDetail({ params, searchParams }: { params: Promise<{ eid: string; tid: string }>; searchParams: Promise<{ qr?: string }> }) {
  const { eid, tid } = await params;
  const { qr } = await searchParams;
  const { actor, isOrg, roles } = await requirePanel(eid, "PARTICIPANT", "INSTRUCTOR", "ASSISTANT");
  const t = await db.training.findUnique({
    where: { id: tid },
    include: { staff: { include: { user: { select: { id: true, name: true } } } }, materials: { orderBy: { createdAt: "desc" } }, questions: { orderBy: { createdAt: "desc" } }, feedback: true },
  });
  if (!t || t.eventId !== eid) notFound();
  const isStaff = isOrg || t.staff.some((s) => s.userId === actor.id);
  const isPart = roles.has("PARTICIPANT");
  const participants = isStaff ? await db.eventRole.findMany({ where: { eventId: eid, role: "PARTICIPANT", revokedAt: null }, include: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } }) : [];
  const atts = isStaff ? await db.attendance.findMany({ where: { trainingId: tid }, include: { history: { orderBy: { createdAt: "desc" }, take: 3 } } }) : [];
  const askers = await db.user.findMany({ where: { id: { in: t.questions.map((q) => q.userId) } }, select: { id: true, name: true } });
  const myFb = t.feedback.find((f) => f.userId === actor.id);
  const avg = t.feedback.length ? (t.feedback.reduce((s, f) => s + f.rating, 0) / t.feedback.length).toFixed(1) : null;
  const allStaff = isOrg ? await db.eventRole.findMany({ where: { eventId: eid, role: { in: ["INSTRUCTOR", "ASSISTANT"] }, revokedAt: null }, include: { user: { select: { id: true, name: true } } } }) : [];
  const plannedMin = Math.round((t.endsAt.getTime() - t.startsAt.getTime()) / 60000);

  if (qr && isStaff) {
    return (
      <div className="mx-auto max-w-lg text-center">
        <h1 className="mb-2 text-2xl font-semibold">{t.title}</h1>
        <p className="mb-6 text-muted">Yoklama için QR kodu telefonunuzla okutun</p>
        <LiveQr trainingId={t.id} />
        <Link href={`/panel/${eid}/egitimler/${tid}`} className="mt-6 inline-block text-sm text-brand">← Geri</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href={`/panel/${eid}/egitimler`}>← Eğitimler</Link>} title={t.title} subtitle={`${fmtDateTime(t.startsAt)} – ${fmtDateTime(t.endsAt)} · ${t.location} · Planlanan ${plannedMin} dk`}
        actions={isStaff && <Link href={`?qr=1`} className="inline-flex h-10 items-center rounded-none bg-brand px-4 text-sm font-medium text-white">QR yoklama ekranı</Link>} />
      <p className="whitespace-pre-line text-sm text-muted">{t.description}</p>
      <div className="flex flex-wrap gap-2">{t.staff.map((s) => <Badge key={s.userId}>{s.user.name} · {s.role === "INSTRUCTOR" ? "Eğitmen" : "Yardımcı"}</Badge>)}{avg && <Badge tone="brand">★ {avg} ({t.feedback.length})</Badge>}</div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Materyaller">
          <ul className="space-y-2 text-sm">
            {t.materials.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span><Badge>{MAT[m.type]}</Badge> {m.title}</span>
                {m.fileId ? <a href={`/dosya/${m.fileId}`} className="text-brand">İndir</a> : m.url ? <a href={m.url} target="_blank" rel="noopener noreferrer nofollow" className="text-brand">Aç ↗</a> : null}
              </li>
            ))}
            {!t.materials.length && <li className="text-muted">Henüz materyal yok.</li>}
          </ul>
          {isStaff && (
            <ActionForm action={addMaterialAction} resetOnSuccess className="mt-4 border-t border-line pt-4">
              <input type="hidden" name="trainingId" value={t.id} />
              <div className="grid gap-3 md:grid-cols-2">
                <Field name="title" label="Başlık" required />
                <Field name="type" label="Tür" as="select" required options={Object.entries(MAT).map(([v, l]) => ({ value: v, label: l }))} />
                <Field name="file" label="Dosya (PDF/ZIP/görsel)" type="file" accept="application/pdf,application/zip,image/*" />
                <Field name="url" label="veya bağlantı" type="url" placeholder="https://" />
              </div>
              <Submit>Paylaş</Submit>
            </ActionForm>
          )}
        </Card>

        <Card title="Sorular ve cevaplar">
          {(isPart || isStaff) && (
            <ActionForm action={askQuestionAction} resetOnSuccess className="mb-4">
              <input type="hidden" name="trainingId" value={t.id} />
              <Field name="body" label="Sorunuz" as="textarea" rows={2} required maxLength={2000} />
              <Submit variant="secondary">Soru sor</Submit>
            </ActionForm>
          )}
          <ul className="space-y-3">
            {t.questions.map((q) => (
              <li key={q.id} className="rounded-none border border-line p-3 text-sm">
                <p><b>{askers.find((u) => u.id === q.userId)?.name}:</b> {q.body}</p>
                {q.answer ? <p className="mt-2 rounded-none bg-brand/10 p-2 text-sm">↳ {q.answer}</p> : isStaff ? (
                  <ActionForm action={answerQuestionAction} className="mt-2 flex gap-2 space-y-0">
                    <input type="hidden" name="questionId" value={q.id} />
                    <input name="answer" aria-label="Cevap" className={inputCls} required maxLength={4000} /><Submit variant="secondary">Yanıtla</Submit>
                  </ActionForm>
                ) : <p className="mt-1 text-xs text-muted">Yanıt bekleniyor</p>}
              </li>
            ))}
          </ul>
        </Card>

        {isPart && new Date() >= t.startsAt && (
          <Card title="Eğitimi değerlendir">
            <ActionForm action={feedbackAction}>
              <input type="hidden" name="trainingId" value={t.id} />
              <Field name="rating" label="Puan" as="select" required defaultValue={myFb ? String(myFb.rating) : ""} options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: "★".repeat(n) }))} />
              <Field name="comment" label="Yorum" as="textarea" rows={2} defaultValue={myFb?.comment ?? ""} maxLength={1000} />
              <Submit variant="secondary">Gönder</Submit>
            </ActionForm>
          </Card>
        )}

        {isOrg && (
          <Card title="Gerçekleşen süre ve hakediş">
            {t.actualApprovedAt ? (
              <p className="text-sm">✅ {t.actualMinutes} dk onaylandı ({fmtDateTime(t.actualApprovedAt)}). Değişiklik için <Link className="text-brand" href={`/panel/${eid}/ucretler`}>hakediş düzeltmesi</Link> kullanın.</p>
            ) : (
              <ActionForm action={approveDurationAction}>
                <input type="hidden" name="trainingId" value={t.id} />
                <Field name="minutes" label="Gerçekleşen süre (dk)" type="number" min={1} max={1440} required defaultValue={plannedMin} hint={`Planlanan: ${plannedMin} dk. Onayla birlikte her eğitmen için o anki tarifeyle hakediş oluşur.`} />
                <Submit>Süreyi onayla</Submit>
              </ActionForm>
            )}
          </Card>
        )}
      </div>

      {isStaff && (
        <Card title={`Yoklama (${atts.filter((a) => a.status !== "ABSENT").length}/${participants.length})`}>
          <Table head={["Katılımcı", "Durum", "Yöntem", "Değiştir", "Geçmiş"]} empty={!participants.length}>
            {participants.map(({ user }) => {
              const a = atts.find((x) => x.userId === user.id);
              return (
                <tr key={user.id}>
                  <Td>{user.name}</Td>
                  <Td>{a ? <Badge tone={a.status === "ABSENT" ? "danger" : a.status === "LATE" ? "warn" : "ok"}>{STATUS[a.status]}</Badge> : <span className="text-muted">—</span>}</Td>
                  <Td className="text-muted">{a?.method ?? ""}</Td>
                  <Td>
                    <ActionForm action={setAttendanceAction} className="flex gap-1 space-y-0">
                      <input type="hidden" name="trainingId" value={t.id} /><input type="hidden" name="userId" value={user.id} />
                      <select name="status" aria-label="Durum" defaultValue={a?.status ?? "PRESENT"} className={`${inputCls} h-8 py-0`}>{Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                      <input name="reason" aria-label="Gerekçe" placeholder="Gerekçe" className={`${inputCls} h-8 py-0`} maxLength={300} />
                      <Submit variant="secondary">Kaydet</Submit>
                    </ActionForm>
                  </Td>
                  <Td className="text-xs text-muted">{a?.history.map((h) => <div key={h.id}>{h.oldStatus ? STATUS[h.oldStatus] : "—"} → {STATUS[h.newStatus]} · {fmtDateTime(h.createdAt)}</div>)}</Td>
                </tr>
              );
            })}
          </Table>
        </Card>
      )}

      {isOrg && (
        <Card title="Eğitimi düzenle">
          <ActionForm action={upsertTrainingAction}>
            <input type="hidden" name="eventId" value={eid} /><input type="hidden" name="trainingId" value={t.id} />
            <div className="grid gap-4 md:grid-cols-2">
              <Field name="title" label="Başlık" required defaultValue={t.title} />
              <Field name="location" label="Konum" required defaultValue={t.location} />
              <Field name="startsAt" label="Başlangıç" type="datetime-local" required defaultValue={toLocalInput(t.startsAt)} />
              <Field name="endsAt" label="Bitiş" type="datetime-local" required defaultValue={toLocalInput(t.endsAt)} />
              <div>
                <span className="mb-1 block text-sm font-medium">Eğitmenler</span>
                {allStaff.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name={s.role === "INSTRUCTOR" ? "instructors" : "assistants"} value={s.user.id} defaultChecked={t.staff.some((x) => x.userId === s.user.id)} /> {s.user.name} <span className="text-muted">({s.role === "INSTRUCTOR" ? "eğitmen" : "yardımcı"})</span></label>
                ))}
              </div>
            </div>
            <Field name="description" label="Açıklama" as="textarea" defaultValue={t.description} />
            <Submit>Güncelle (katılımcılara bildirilir)</Submit>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
