import { notFound } from "next/navigation";
import Link from "next/link";
import { MailCheck, ShieldCheck } from "lucide-react";
import { db } from "@/server/db";
import { getActor } from "@/server/auth/session";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Badge, Card, PageHeader, inputCls } from "@/components/ui";
import { themeStyle } from "@/components/event-theme";
import { parseEventConfig } from "@/lib/event-config";
import { APP_STATUS_LABEL, CATEGORY_LABEL, eventPhase, fmtDateTime } from "@/lib/phase";
import { requestApplicantLinkAction } from "@/app/actions/auth";
import { respondInviteAction, submitApplicationAction, withdrawAction } from "@/app/actions/apply";

export const metadata = { title: "Başvuru" };

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await db.event.findUnique({ where: { slug }, include: { activeTheme: true } });
  if (!ev || ev.status !== "PUBLISHED") notFound();
  const cfg = parseEventConfig(ev.config);
  const actor = await getActor();
  const phase = eventPhase(ev);
  const open = phase === "APPLICATION";
  const user = actor ? await db.user.findUnique({ where: { id: actor.id } }) : null;
  const eligible = !!user?.emailVerifiedAt && cfg.allowedEmailDomains.includes(user.email.split("@")[1] ?? "");
  const app = actor ? await db.application.findUnique({ where: { eventId_userId: { eventId: ev.id, userId: actor.id } }, include: { department: true } }) : null;
  const faculties = await db.faculty.findMany({ where: { isActive: true }, include: { departments: { where: { isActive: true }, orderBy: { name: "asc" } } }, orderBy: { name: "asc" } });

  return (
    <div style={themeStyle(ev.activeTheme)} className="mx-auto max-w-3xl font-sans">
      <PageHeader eyebrow={ev.name} title="Başvuru" subtitle={`Başvurular ${fmtDateTime(ev.applicationStart)} – ${fmtDateTime(ev.applicationEnd)} arasında alınır. Yalnızca Balıkesir Üniversitesi öğrencileri başvurabilir.`} />

      {app && (
        <Card className="mb-6" title="Başvuru durumu" action={<Badge tone={app.status === "CONFIRMED" || app.status === "INVITED" ? "ok" : app.status === "REJECTED" ? "danger" : "brand"}>{APP_STATUS_LABEL[app.status]}</Badge>}>
          <p className="text-sm text-muted">{CATEGORY_LABEL[app.category]} · {app.department.name} · {app.classYear}. sınıf · Son güncelleme {fmtDateTime(app.updatedAt)}</p>
          {app.status === "INVITED" && app.inviteExpiresAt && (
            <div className="mt-4 rounded-none border border-ok/40 bg-ok/10 p-4">
              <p className="text-sm">🎉 Kabul edildiniz! Katılımınızı <b>{fmtDateTime(app.inviteExpiresAt)}</b> tarihine kadar onaylayın.</p>
              {!user?.passwordHash && <p className="mt-1 text-xs text-muted">Hesabınızı etkinleştirmek için e-postanıza gönderilen aktivasyon bağlantısını kullanın.</p>}
              <div className="mt-3 flex gap-2">
                <ActionForm action={respondInviteAction} className="space-y-0"><input type="hidden" name="applicationId" value={app.id} /><input type="hidden" name="accept" value="true" /><Submit>Katılımı onayla</Submit></ActionForm>
                <ActionForm action={respondInviteAction} className="space-y-0"><input type="hidden" name="applicationId" value={app.id} /><input type="hidden" name="accept" value="false" /><ConfirmButton message="Katılımı reddederseniz kontenjanınız yedek adaya verilir. Bu işlem geri alınamaz.">Reddet</ConfirmButton></ActionForm>
              </div>
            </div>
          )}
          {app.status === "CONFIRMED" && <p className="mt-3 text-sm">Katılımınız onaylandı. <Link href="/panel" className="text-brand">Panelinize gidin →</Link></p>}
          {(app.status === "SUBMITTED" || app.status === "WAITLISTED") && (
            <ActionForm action={withdrawAction} className="mt-3"><input type="hidden" name="applicationId" value={app.id} /><ConfirmButton message="Başvurunuzu geri çekmek istediğinize emin misiniz?">Başvuruyu geri çek</ConfirmButton></ActionForm>
          )}
        </Card>
      )}

      {!open && !app && <Card><p className="text-sm text-muted">Başvuru dönemi şu anda kapalı.</p></Card>}

      {open && !eligible && (
        <Card title={<span className="flex items-center gap-2"><MailCheck className="size-4 text-brand" />1. Adım · Üniversite e-postanı doğrula</span>}>
          <p className="mb-4 text-sm text-muted">Öğrenci durumunu doğrulamak için <b>@{cfg.allowedEmailDomains.join(" / @")}</b> uzantılı e-postanı gir. Tek kullanımlık, 20 dakika geçerli bir bağlantı göndereceğiz. Şifre gerekmez.</p>
          {user && <p className="mb-3 text-sm text-warn">{user.email} adresi bu etkinliğe başvuru için uygun değil. Üniversite e-postanızla doğrulayın.</p>}
          <ActionForm action={requestApplicantLinkAction}>
            <input type="hidden" name="eventId" value={ev.id} />
            <Field name="email" label="Üniversite e-postası" type="email" required placeholder={`ogrencino@${cfg.allowedEmailDomains[0]}`} autoComplete="email" />
            <Submit>Doğrulama bağlantısı gönder</Submit>
          </ActionForm>
        </Card>
      )}

      {open && eligible && (!app || app.status === "SUBMITTED") && (
        <Card title={app ? "Başvuruyu güncelle" : "2. Adım · Başvuru formu"}>
          <p className="mb-4 flex items-center gap-2 text-xs text-muted"><ShieldCheck className="size-4 text-ok" />{user!.email} doğrulandı. Kişisel verileriniz yalnızca organizatörlerce, seçim amacıyla görülür.</p>
          <ActionForm action={submitApplicationAction}>
            <input type="hidden" name="eventId" value={ev.id} />
            <input type="hidden" name="existing" value={app ? "1" : "0"} />
            <div className="grid gap-4 md:grid-cols-2">
              <Field name="fullName" label="Ad soyad" required defaultValue={app?.fullName ?? ""} autoComplete="name" maxLength={100} />
              <Field name="studentNo" label="Öğrenci numarası" required defaultValue={app?.studentNo ?? ""} maxLength={12} />
              <Field name="phone" label="Telefon" type="tel" required defaultValue={app?.phone ?? ""} autoComplete="tel" placeholder="05xx xxx xx xx" />
              <div>
                <label htmlFor="departmentId" className="mb-1 block text-sm font-medium">Fakülte / Bölüm <span className="text-danger">*</span></label>
                <select id="departmentId" name="departmentId" required defaultValue={app?.departmentId ?? ""} className={inputCls}>
                  <option value="">Seçin…</option>
                  {faculties.map((f) => <optgroup key={f.id} label={f.name}>{f.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>)}
                </select>
              </div>
              <Field name="classYear" label="Sınıf" as="select" required defaultValue={app?.classYear ? String(app.classYear) : ""} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n}. sınıf` }))} />
              <Field name="gpa" label="Genel not ortalaması (GNO)" type="number" step="0.01" min={0} max={4} required defaultValue={app ? Number(app.gpa).toFixed(2) : ""} />
              <Field name="category" label="Kategori" as="select" required defaultValue={app?.category ?? ""} options={[{ value: "PROGRAMMER", label: "Yazılımcı (programcı)" }, { value: "DESIGNER", label: "Tasarımcı" }]} />
              <Field name="transcript" label="Transkript (PDF)" type="file" accept="application/pdf" required={!app} hint={`En fazla ${cfg.transcriptMaxMb} MB, yalnızca PDF.${app ? " Değiştirmek istemiyorsanız boş bırakın." : ""}`} />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field name="github" label="GitHub kullanıcı adı" required={cfg.requiredOptional.github} defaultValue={app?.github ?? ""} placeholder="kullanici-adi" />
              <Field name="portfolio" label="Portfolyo bağlantısı" type="url" required={cfg.requiredOptional.portfolio} defaultValue={app?.portfolio ?? ""} placeholder="https://" />
            </div>
            <Field name="tools" label="Bildiğiniz teknolojiler / araçlar" required={cfg.requiredOptional.tools} defaultValue={app?.tools ?? ""} placeholder="Unity, Godot, Blender, Figma…" maxLength={500} />
            <Field name="experience" label="Önceki oyun geliştirme deneyimi" as="textarea" required={cfg.requiredOptional.experience} defaultValue={app?.experience ?? ""} maxLength={2000} />
            <Field name="motivation" label="Katılım motivasyonunuz" as="textarea" required={cfg.requiredOptional.motivation} defaultValue={app?.motivation ?? ""} maxLength={2000} />
            {cfg.customFields.map((f) => (
              <Field key={f.key} name={`extra.${f.key}`} label={f.label} required={f.required} as={f.type === "textarea" ? "textarea" : f.type === "select" ? "select" : "input"} type={f.type === "url" ? "url" : "text"} options={f.options?.map((o) => ({ value: o, label: o }))} defaultValue={((app?.extra ?? {}) as Record<string, string>)[f.key] ?? ""} />
            ))}
            <Submit>{app ? "Güncelle" : "Başvuruyu gönder"}</Submit>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
