import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader } from "@/components/ui";
import { pageUser } from "@/server/auth/authz";
import { db } from "@/server/db";
import { logoutAction, revokeSessionAction, updateProfileAction } from "../actions/auth";
import { fmtDateTime, ROLE_LABEL } from "@/lib/phase";

export const metadata = { title: "Hesabım" };
export default async function Page() {
  const a = await pageUser();
  const [user, sessions, roles] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: a.id } }),
    db.session.findMany({ where: { userId: a.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } }),
    db.eventRole.findMany({ where: { userId: a.id, revokedAt: null }, include: { event: { select: { name: true } } } }),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Hesabım" subtitle={user.email} actions={<form action={logoutAction}><button className="h-9 rounded-none px-3 text-sm glass">Çıkış yap</button></form>} />
      <div className="flex flex-wrap gap-2">
        {user.isSystemAdmin && <Badge tone="brand">Sistem yöneticisi</Badge>}
        {roles.map((r) => <Badge key={r.id}>{r.event.name}: {ROLE_LABEL[r.role]}</Badge>)}
      </div>
      <Card title="Profil">
        <ActionForm action={updateProfileAction}>
          <Field name="name" label="Ad soyad" defaultValue={user.name} required />
          <Field name="bio" label="Kısa biyografi" as="textarea" defaultValue={user.bio ?? ""} maxLength={500} />
          <Submit>Kaydet</Submit>
        </ActionForm>
      </Card>
      <Card title="Güvenlik" action={<Link href="/hesap/sifre" className="text-sm text-brand">Şifre değiştir →</Link>}>
        <h3 className="mb-2 text-sm font-medium">Aktif oturumlar</h3>
        <ul className="divide-y divide-line text-sm">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2">
              <span className="truncate text-muted">{s.userAgent?.slice(0, 70) ?? "Bilinmeyen cihaz"} · {fmtDateTime(s.lastSeenAt)} {s.id === a.sessionId && <Badge tone="ok">Bu cihaz</Badge>}</span>
              {s.id !== a.sessionId && (
                <ActionForm action={revokeSessionAction} className="space-y-0"><input type="hidden" name="id" value={s.id} /><Submit variant="secondary">Kapat</Submit></ActionForm>
              )}
            </li>
          ))}
        </ul>
        <ActionForm action={revokeSessionAction} className="mt-3"><input type="hidden" name="all" value="true" /><Submit variant="secondary">Diğer tüm oturumları kapat</Submit></ActionForm>
      </Card>
    </div>
  );
}
