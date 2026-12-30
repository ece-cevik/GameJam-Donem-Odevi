import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/phase";
import { upsertTrainingAction } from "@/app/actions/training";

const dayFmt = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Istanbul" });
const timeFmt = new Intl.DateTimeFormat("tr-TR", { timeStyle: "short", timeZone: "Europe/Istanbul" });

export default async function Trainings({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { isOrg, actor } = await requirePanel(eid, "PARTICIPANT", "INSTRUCTOR", "ASSISTANT");
  const [trainings, staff, myAtt] = await Promise.all([
    db.training.findMany({ where: { eventId: eid }, orderBy: { startsAt: "asc" }, include: { staff: { include: { user: { select: { name: true } } } }, _count: { select: { materials: true, questions: true } } } }),
    isOrg ? db.eventRole.findMany({ where: { eventId: eid, role: { in: ["INSTRUCTOR", "ASSISTANT"] }, revokedAt: null }, include: { user: { select: { id: true, name: true } } } }) : [],
    db.attendance.findMany({ where: { userId: actor.id, training: { eventId: eid } } }),
  ]);
  const byDay = new Map<string, typeof trainings>();
  for (const t of trainings) {
    const k = dayFmt.format(t.startsAt);
    byDay.set(k, [...(byDay.get(k) ?? []), t]);
  }
  const now = new Date();
  return (
    <div className="space-y-6">
      <PageHeader title="Eğitim takvimi" subtitle="Program değişiklikleri katılımcılara bildirim olarak iletilir." />
      {!trainings.length && <Empty title="Henüz eğitim planlanmadı" />}
      <div className="space-y-6">
        {[...byDay.entries()].map(([day, list]) => (
          <section key={day}>
            <h2 className="mb-2 text-sm font-semibold capitalize text-muted">{day}</h2>
            <div className="space-y-2">
              {list.map((t) => {
                const live = now >= t.startsAt && now <= t.endsAt;
                const att = myAtt.find((a) => a.trainingId === t.id);
                return (
                  <Link key={t.id} href={`/panel/${eid}/egitimler/${t.id}`} className={`glass flex flex-wrap items-center gap-4 rounded-none p-4 hover:border-brand/60 ${live ? "ring-brand" : ""}`}>
                    <div className="w-28 font-mono text-sm">{timeFmt.format(t.startsAt)}–{timeFmt.format(t.endsAt)}</div>
                    <div className="min-w-0 flex-1"><div className="font-medium">{t.title}</div><div className="text-xs text-muted">{t.location} · {t.staff.map((s) => `${s.user.name}${s.role === "ASSISTANT" ? " (yrd.)" : ""}`).join(", ")}</div></div>
                    <div className="flex gap-1">{live && <Badge tone="brand">Şimdi</Badge>}{att && <Badge tone="ok">{att.status === "LATE" ? "Geç" : att.status === "EXCUSED" ? "Mazeretli" : att.status === "ABSENT" ? "Devamsız" : "Katıldın"}</Badge>}<Badge>{t._count.materials} materyal</Badge></div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {isOrg && (
        <Card title="Yeni eğitim planla">
          <ActionForm action={upsertTrainingAction} resetOnSuccess>
            <input type="hidden" name="eventId" value={eid} />
            <div className="grid gap-4 md:grid-cols-2">
              <Field name="title" label="Başlık" required />
              <Field name="location" label="Konum" required />
              <Field name="startsAt" label="Başlangıç" type="datetime-local" required />
              <Field name="endsAt" label="Bitiş" type="datetime-local" required />
              <Field name="instructors" label="Eğitmen(ler)" as="select" multiple options={staff.map((s) => ({ value: s.user.id, label: s.user.name })).filter((_, i) => staff[i]!.role === "INSTRUCTOR")} hint="Ctrl/Cmd ile birden fazla seçin" />
              <Field name="assistants" label="Yardımcı eğitmen(ler)" as="select" multiple options={staff.filter((s) => s.role === "ASSISTANT").map((s) => ({ value: s.user.id, label: s.user.name }))} />
            </div>
            <Field name="description" label="Açıklama" as="textarea" />
            <Submit>Eğitimi kaydet</Submit>
          </ActionForm>
          <p className="mt-2 text-xs text-muted">Son güncelleme: {fmtDateTime(now)}</p>
        </Card>
      )}
    </div>
  );
}
