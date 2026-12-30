import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/server/auth/authz";
import { db } from "@/server/db";
import { DEFAULT_TEMPLATES } from "@/server/mail/templates";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader, Table, Td, inputCls } from "@/components/ui";
import { eventPhase, fmtDateTime, PHASE_LABEL } from "@/lib/phase";
import { createEventAction, emailTemplateAction, facultyAction, retryEmailAction, toggleDepartmentAction, userActiveAction } from "../actions/org";

export const metadata = { title: "Sistem yönetimi" };
export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const a = await pageUser();
  if (!a.isSystemAdmin) notFound();
  const q = (await searchParams).q?.slice(0, 60);
  const [events, users, faculties, templates, failed] = await Promise.all([
    db.event.findMany({ orderBy: { createdAt: "desc" } }),
    db.user.findMany({ where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}, orderBy: { createdAt: "desc" }, take: 50, include: { eventRoles: { where: { revokedAt: null }, select: { role: true } } } }),
    db.faculty.findMany({ orderBy: { name: "asc" }, include: { departments: { orderBy: { name: "asc" } } } }),
    db.emailTemplate.findMany(),
    db.emailOutbox.findMany({ where: { status: "FAILED" }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const y = new Date().getFullYear();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Sistem yöneticisi" title="Yönetim" />
      <Card title="Etkinlikler">
        <Table head={["Etkinlik", "Yıl", "Durum", "Aşama", ""]}>
          {events.map((e) => <tr key={e.id}><Td className="font-medium">{e.name}</Td><Td>{e.year}</Td><Td><Badge>{e.status}</Badge></Td><Td>{PHASE_LABEL[eventPhase(e)]}</Td><Td><Link href={`/panel/${e.id}/ayarlar`} className="text-brand">Yönet</Link></Td></tr>)}
        </Table>
        <details className="mt-4"><summary className="cursor-pointer text-sm font-medium text-brand">+ Yeni etkinlik (aynı yılda birden fazla olabilir)</summary>
          <ActionForm action={createEventAction} className="mt-4">
            <div className="grid gap-3 md:grid-cols-3">
              <Field name="name" label="Ad" required /><Field name="slug" label="Kısa ad (URL)" required placeholder={`game-jam-${y}`} /><Field name="year" label="Yıl" type="number" required defaultValue={y} />
              <Field name="location" label="Konum" required defaultValue="BAÜN Teknokent" /><Field name="contactEmail" label="İletişim e-postası" type="email" required />
              <Field name="copyFrom" label="Önceki ayarlardan kopyala" as="select" options={events.map((e) => ({ value: e.id, label: `${e.name} (${e.year})` }))} />
              {[["applicationStart", "Başvuru başlangıcı"], ["applicationEnd", "Başvuru bitişi"], ["trainingStart", "Eğitim başlangıcı"], ["trainingEnd", "Eğitim bitişi"], ["creativeDeadline", "Yaratıcı girdi son tarihi"], ["themeRevealAt", "Tema açıklanma"], ["jamStart", "Jam başlangıcı"], ["jamEnd", "Teslim son tarihi"], ["resultsAt", "Sonuçlar"]].map(([k, l]) => <Field key={k} name={k!} label={l!} type="datetime-local" required />)}
              <Field name="confirmDays" label="Onay süresi (gün)" type="number" defaultValue={3} required />
              <Field name="programmerQuota" label="Yazılımcı kontenjanı" type="number" defaultValue={16} required />
              <Field name="designerQuota" label="Tasarımcı kontenjanı" type="number" defaultValue={8} required />
            </div>
            <Field name="description" label="Açıklama" as="textarea" required />
            <Submit>Taslak etkinlik oluştur</Submit>
          </ActionForm>
        </details>
      </Card>
      <Card title="Kullanıcılar">
        <form className="mb-3 flex gap-2" role="search"><input name="q" defaultValue={q} placeholder="Ad veya e-posta" aria-label="Kullanıcı ara" className={`${inputCls} max-w-xs`} /><button className="h-10 rounded-none px-4 text-sm glass">Ara</button></form>
        <Table head={["Ad", "E-posta", "Roller", "Durum", ""]}>
          {users.map((u) => (
            <tr key={u.id}><Td>{u.name} {u.isSystemAdmin && <Badge tone="brand">Admin</Badge>}</Td><Td className="text-muted">{u.email}</Td><Td className="text-xs">{[...new Set(u.eventRoles.map((r) => r.role))].join(", ") || "—"}</Td><Td>{u.isActive ? <Badge tone="ok">Aktif</Badge> : <Badge tone="danger">Pasif</Badge>}</Td>
              <Td>{u.id !== a.id && <ActionForm action={userActiveAction} className="space-y-0"><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="active" value={String(!u.isActive)} />{u.isActive ? <ConfirmButton message="Kullanıcı pasifleştirilecek ve tüm oturumları kapatılacak.">Pasifleştir</ConfirmButton> : <Submit variant="secondary">Etkinleştir</Submit>}</ActionForm>}</Td></tr>
          ))}
        </Table>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Fakülte / bölüm listeleri">
          <ActionForm action={facultyAction} resetOnSuccess className="mb-4 grid gap-2 md:grid-cols-3 md:items-end md:space-y-0"><Field name="faculty" label="Fakülte" required /><Field name="department" label="Bölüm" /><Submit>Ekle</Submit></ActionForm>
          <div className="max-h-96 space-y-3 overflow-auto">{faculties.map((f) => <div key={f.id}><div className="text-sm font-medium">{f.name}</div><ul className="ml-3 text-sm">{f.departments.map((d) => <li key={d.id} className="flex items-center justify-between"><span className={d.isActive ? "" : "line-through opacity-50"}>{d.name}</span><ActionForm action={toggleDepartmentAction} className="space-y-0"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="active" value={String(!d.isActive)} /><button className="text-xs text-brand">{d.isActive ? "Pasifleştir" : "Etkinleştir"}</button></ActionForm></li>)}</ul></div>)}</div>
        </Card>
        <Card title="Başarısız e-postalar">
          <ul className="space-y-2 text-sm">{failed.map((m) => <li key={m.id} className="flex justify-between gap-2"><span>{m.to} · {m.subject} <span className="text-xs text-muted">{fmtDateTime(m.createdAt)}</span></span><ActionForm action={retryEmailAction} className="space-y-0"><input type="hidden" name="id" value={m.id} /><Submit variant="secondary">Tekrar</Submit></ActionForm></li>)}{!failed.length && <li className="text-muted">Başarısız e-posta yok.</li>}</ul>
        </Card>
      </div>
      <Card title="E-posta şablonları">
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(DEFAULT_TEMPLATES).map(([key, def]) => {
            const t = templates.find((x) => x.key === key);
            return (
              <ActionForm key={key} action={emailTemplateAction} className="rounded-none border border-line p-3">
                <input type="hidden" name="key" value={key} />
                <div className="text-sm font-semibold">{key} <span className="text-xs font-normal text-muted">{def.vars.map((v) => `{{${v}}}`).join(" ")}</span></div>
                <Field name="subject" label="Konu" required defaultValue={t?.subject ?? def.subject} />
                <Field name="body" label="Metin" as="textarea" rows={4} required defaultValue={t?.body ?? def.body} />
                <Submit variant="secondary">Kaydet</Submit>
              </ActionForm>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
