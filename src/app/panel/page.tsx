import Link from "next/link";
import { pageUser } from "@/server/auth/authz";
import { db } from "@/server/db";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { themeStyle } from "@/components/event-theme";
import { readNotificationsAction } from "../actions/misc";
import { APP_STATUS_LABEL, eventPhase, fmtDateTime, PHASE_LABEL, ROLE_LABEL } from "@/lib/phase";

export const metadata = { title: "Panel" };
export default async function Panel() {
  const a = await pageUser();
  const [roles, apps, notifs, adminEvents] = await Promise.all([
    db.eventRole.findMany({ where: { userId: a.id, revokedAt: null }, include: { event: { include: { activeTheme: true } } }, orderBy: { createdAt: "desc" } }),
    db.application.findMany({ where: { userId: a.id }, include: { event: true } }),
    db.notification.findMany({ where: { userId: a.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    a.isSystemAdmin ? db.event.findMany({ include: { activeTheme: true }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const events = new Map<string, { event: (typeof roles)[number]["event"]; roles: string[] }>();
  for (const r of roles) {
    const e = events.get(r.eventId) ?? { event: r.event, roles: [] };
    e.roles.push(ROLE_LABEL[r.role]);
    events.set(r.eventId, e);
  }
  for (const e of adminEvents) if (!events.has(e.id)) events.set(e.id, { event: e, roles: ["Sistem yöneticisi"] });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Panel" title={`Merhaba, ${a.name.split(" ")[0]} 👋`} subtitle="Rol aldığın etkinlikler ve bildirimlerin." />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          {[...events.values()].map(({ event, roles }) => (
            <Link key={event.id} href={`/panel/${event.id}`} style={themeStyle(event.activeTheme)} className="glass block rounded-none p-5 hover:border-brand/60">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{event.name}</h2><Badge tone="brand">{PHASE_LABEL[eventPhase(event)]}</Badge></div>
              <div className="mt-2 flex flex-wrap gap-1">{roles.map((r) => <Badge key={r}>{r}</Badge>)}</div>
            </Link>
          ))}
          {apps.filter((x) => !events.has(x.eventId)).map((x) => (
            <Link key={x.id} href={`/basvuru/${x.event.slug}`} className="glass block rounded-none p-5 hover:border-brand/60">
              <div className="flex items-center justify-between"><h2 className="font-semibold">{x.event.name}</h2><Badge>{APP_STATUS_LABEL[x.status]}</Badge></div>
              <p className="mt-1 text-sm text-muted">Başvuru durumunu görüntüle →</p>
            </Link>
          ))}
          {!events.size && !apps.length && <Empty title="Henüz bir etkinlikte rolün yok">Ana sayfadan açık etkinliklere başvurabilirsin.</Empty>}
        </div>
        <Card title="Bildirimler" action={notifs.some((n) => !n.readAt) && <ActionForm action={readNotificationsAction} className="space-y-0"><Submit variant="secondary">Tümünü okundu say</Submit></ActionForm>}>
          <ul className="space-y-3">
            {notifs.map((n) => (
              <li key={n.id} className={n.readAt ? "opacity-60" : ""}>
                {n.link?.startsWith("/") ? <Link href={n.link} className="text-sm font-medium hover:text-brand">{n.title}</Link> : <span className="text-sm font-medium">{n.title}</span>}
                <p className="text-xs text-muted">{n.body}</p>
                <p className="text-[11px] text-muted">{fmtDateTime(n.createdAt)}</p>
              </li>
            ))}
            {!notifs.length && <li className="text-sm text-muted">Bildirim yok.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
