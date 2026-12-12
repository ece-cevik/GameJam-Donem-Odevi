import Link from "next/link";
import { loadPanel } from "@/server/panel";
import { db } from "@/server/db";
import { attendanceSummary } from "@/server/services/trainings";
import { readJamTheme } from "@/server/services/games";
import { Badge, Card, PageHeader, Stat } from "@/components/ui";
import { Countdown } from "@/components/client";
import { parseEventConfig } from "@/lib/event-config";
import { eventPhase, fmtDateTime, fmtMoney, PHASE_LABEL } from "@/lib/phase";

export default async function Overview({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { actor, event, roles, isOrg } = await loadPanel(eid);
  const cfg = parseEventConfig(event.config);
  const now = new Date();
  const jam = await readJamTheme(actor, eid);
  const upcoming = await db.training.findMany({ where: { eventId: eid, endsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 4 });

  const isPart = roles.has("PARTICIPANT");
  const myAtt = isPart ? (await attendanceSummary(eid, [actor.id]))[0] : null;
  const myTeam = isPart ? await db.teamMember.findUnique({ where: { eventId_userId: { eventId: eid, userId: actor.id } }, include: { team: { include: { members: { include: { user: { select: { name: true } } } } } } } }) : null;
  const myCreative = isPart ? await db.creativeInput.findUnique({ where: { eventId_userId: { eventId: eid, userId: actor.id } } }) : null;
  const myPayout = roles.has("INSTRUCTOR") || roles.has("ASSISTANT") ? await db.payout.aggregate({ where: { eventId: eid, userId: actor.id }, _sum: { amount: true, approvedMinutes: true } }) : null;
  const juryTodo = roles.has("JURY") ? await db.game.count({ where: { eventId: eid, finalVersionId: { not: null }, evaluations: { none: { juryId: actor.id, status: "SUBMITTED" } } } }) : 0;
  const org = isOrg
    ? await Promise.all([
        db.application.groupBy({ by: ["category", "status"], where: { eventId: eid }, _count: true }),
        db.emailOutbox.count({ where: { status: "FAILED" } }),
        db.supportRequest.count({ where: { team: { eventId: eid }, status: { not: "RESOLVED" } } }),
        db.mediaReport.count({ where: { post: { eventId: eid }, resolvedAt: null } }),
      ])
    : null;
  const cnt = (cat: string, st: string[]) => org?.[0].filter((x) => x.category === cat && st.includes(x.status)).reduce((s, x) => s + x._count, 0) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={PHASE_LABEL[eventPhase(event)]} title="Etkinlik özeti" />
      {isOrg && org && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Başvuru" value={org[0].reduce((s, x) => s + x._count, 0)} />
          <Stat label="Yazılımcı (kabul/kontenjan)" value={`${cnt("PROGRAMMER", ["INVITED", "CONFIRMED"])}/${event.programmerQuota}`} hint={`${cnt("PROGRAMMER", ["CONFIRMED"])} onaylı`} />
          <Stat label="Tasarımcı (kabul/kontenjan)" value={`${cnt("DESIGNER", ["INVITED", "CONFIRMED"])}/${event.designerQuota}`} hint={`${cnt("DESIGNER", ["CONFIRMED"])} onaylı`} />
          <Stat label="Dikkat bekleyen" value={org[1] + org[2] + org[3]} hint={`${org[1]} başarısız e-posta · ${org[2]} destek · ${org[3]} medya bildirimi`} />
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        {isPart && myAtt && (
          <Card title="Devam durumum">
            <div className="flex items-end gap-3"><span className="text-4xl font-semibold tabular-nums">%{myAtt.pct}</span><Badge tone={myAtt.meets ? "ok" : "danger"}>{myAtt.meets ? "Koşul sağlanıyor" : `Eşik %${cfg.attendance.thresholdPct}`}</Badge></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-fg/10"><div className="h-full bg-gradient-to-r from-brand to-accent" style={{ width: `${myAtt.pct}%` }} /></div>
            <p className="mt-2 text-xs text-muted">{myAtt.present} var · {myAtt.late} geç · {myAtt.excused} mazeretli · {myAtt.absent} devamsız / {myAtt.total} eğitim</p>
            {myAtt.warn && <p className="mt-2 text-sm text-warn">⚠ Devam oranınız uyarı eşiğinin altında.</p>}
          </Card>
        )}
        {isPart && (
          <Card title="Takımım">
            {myTeam ? (
              <>
                <div className="font-semibold">{myTeam.team.name}</div>
                <div className="mt-1 text-sm text-muted">{myTeam.team.members.map((m) => m.user.name).join(" · ")}</div>
                <Link href={`/panel/${eid}/takim`} className="mt-3 inline-block text-sm text-brand">Çalışma alanına git →</Link>
              </>
            ) : (
              <p className="text-sm text-muted">Takımlar henüz oluşturulmadı. {myCreative ? "✅ Yaratıcı girdilerin kaydedildi." : <Link href={`/panel/${eid}/yaratici`} className="text-brand">Yaratıcı girdilerini gir →</Link>}</p>
            )}
          </Card>
        )}
        {myPayout && (
          <Card title="Hakediş özetim"><div className="text-3xl font-semibold">{fmtMoney(Number(myPayout._sum.amount ?? 0))}</div><p className="text-sm text-muted">{Math.round((myPayout._sum.approvedMinutes ?? 0) / 6) / 10} saat onaylı eğitim</p><Link href={`/panel/${eid}/ucretler`} className="mt-2 inline-block text-sm text-brand">Ayrıntılar →</Link></Card>
        )}
        {roles.has("JURY") && <Card title="Jüri"><p className="text-sm">{juryTodo ? `${juryTodo} oyunun değerlendirmesi bekliyor.` : "Bekleyen değerlendirme yok."}</p><Link href={`/panel/${eid}/juri`} className="mt-2 inline-block text-sm text-brand">Değerlendirmeye git →</Link></Card>}
        <Card title="Game Jam teması">
          {jam.revealed ? <p className="text-2xl font-bold text-gradient">{jam.theme ?? "—"}</p> : <Countdown to={jam.revealAt.toISOString()} label="Temanın açıklanmasına" />}
          {now < event.jamEnd && now > event.jamStart && <p className="mt-3 text-sm text-muted">Teslim son tarihi: <b className="text-fg">{fmtDateTime(event.jamEnd)}</b></p>}
        </Card>
        <Card title="Yaklaşan eğitimler">
          <ul className="space-y-2 text-sm">
            {upcoming.map((t) => <li key={t.id} className="flex justify-between gap-2"><Link href={`/panel/${eid}/egitimler/${t.id}`} className="hover:text-brand">{t.title}</Link><span className="shrink-0 text-muted">{fmtDateTime(t.startsAt)}</span></li>)}
            {!upcoming.length && <li className="text-muted">Planlanmış eğitim yok.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
