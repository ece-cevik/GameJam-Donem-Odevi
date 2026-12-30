import Link from "next/link";
import { requirePanel } from "@/server/panel";
import { db } from "@/server/db";
import { ActionForm, ConfirmButton, Field, Submit } from "@/components/form";
import { Check } from "@/components/check";
import { Badge, Card, PageHeader, Table, Td, inputCls } from "@/components/ui";
import { FONT_CHOICES, faqSchema, parseEventConfig } from "@/lib/event-config";
import { fmtDateTime, ROLE_LABEL, toLocalInput } from "@/lib/phase";
import { fileUrl } from "@/server/queries";
import { activateThemeAction, assignRoleAction, configFormAction, faqAction, revokeRoleAction, setStatusAction, themeAction, updateEventAction } from "@/app/actions/org";

export default async function Settings({ params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { event: ev } = await requirePanel(eid);
  const cfg = parseEventConfig(ev.config);
  const faq = faqSchema.catch([]).parse(ev.faq);
  const [themes, roles] = await Promise.all([
    db.eventTheme.findMany({ where: { eventId: eid }, orderBy: { version: "desc" } }),
    db.eventRole.findMany({ where: { eventId: eid, revokedAt: null, role: { not: "PARTICIPANT" } }, include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { role: "asc" } }),
  ]);
  const dt = (name: keyof typeof ev, label: string) => <Field name={name} label={label} type="datetime-local" required defaultValue={toLocalInput(ev[name] as Date)} />;
  return (
    <div className="space-y-6">
      <PageHeader title="Etkinlik ayarları" subtitle="Tüm kurallar, tarihler, kontenjanlar ve görsel tema buradan yönetilir; kaynak kodunda sabit değer yoktur."
        actions={<>
          <Link href={`/etkinlik/${ev.slug}`} className="inline-flex h-10 items-center rounded-none px-4 text-sm glass">Ön izle</Link>
          {(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).filter((x) => x !== ev.status).map((st) => (
            <ActionForm key={st} action={setStatusAction} className="space-y-0"><input type="hidden" name="eventId" value={eid} /><input type="hidden" name="status" value={st} />
              {st === "ARCHIVED" ? <ConfirmButton message="Arşivlenen etkinlik değiştirilemez hale gelir.">Arşivle</ConfirmButton> : <Submit variant={st === "PUBLISHED" ? "primary" : "secondary"}>{st === "PUBLISHED" ? "Yayınla" : "Taslağa al"}</Submit>}
            </ActionForm>
          ))}
        </>}
      />
      <Card title={<span>Genel bilgiler ve tarihler <Badge>{ev.status}</Badge></span>}>
        <ActionForm action={updateEventAction}>
          <input type="hidden" name="eventId" value={eid} />
          <div className="grid gap-4 md:grid-cols-3">
            <Field name="name" label="Ad" required defaultValue={ev.name} />
            <Field name="slug" label="Kısa ad (URL)" required defaultValue={ev.slug} />
            <Field name="year" label="Yıl" type="number" required defaultValue={ev.year} />
            <Field name="location" label="Konum" required defaultValue={ev.location} />
            <Field name="contactEmail" label="İletişim e-postası" type="email" required defaultValue={ev.contactEmail} />
            <Field name="contactPhone" label="İletişim telefonu" defaultValue={ev.contactPhone ?? ""} />
          </div>
          <Field name="description" label="Açıklama" as="textarea" required defaultValue={ev.description} />
          <Field name="rules" label="Kurallar" as="textarea" defaultValue={ev.rules} rows={5} />
          <div className="grid gap-4 md:grid-cols-3">
            {dt("applicationStart", "Başvuru başlangıcı")}{dt("applicationEnd", "Başvuru bitişi")}
            <Field name="confirmDays" label="Katılım onay süresi (gün)" type="number" min={1} max={30} required defaultValue={ev.confirmDays} />
            {dt("trainingStart", "Eğitim başlangıcı")}{dt("trainingEnd", "Eğitim bitişi")}{dt("creativeDeadline", "Yaratıcı girdi son tarihi")}
            {dt("jamStart", "Jam başlangıcı")}{dt("jamEnd", "Teslim son tarihi")}{dt("themeRevealAt", "Tema açıklanma zamanı")}
            {dt("resultsAt", "Sonuç açıklama zamanı")}
            <Field name="votingEnd" label="Halk oylaması bitişi (ops.)" type="datetime-local" defaultValue={toLocalInput(ev.votingEnd)} />
            <div />
            <Field name="programmerQuota" label="Yazılımcı kontenjanı" type="number" min={0} required defaultValue={ev.programmerQuota} />
            <Field name="designerQuota" label="Tasarımcı kontenjanı" type="number" min={0} required defaultValue={ev.designerQuota} />
          </div>
          <Submit>Kaydet</Submit>
        </ActionForm>
      </Card>

      <Card title="Kurallar ve yapılandırma">
        <ActionForm action={configFormAction}>
          <input type="hidden" name="eventId" value={eid} />
          <fieldset className="grid gap-4 md:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Başvuru</legend>
            <Field name="domains" label="İzinli e-posta alan adları" required defaultValue={cfg.allowedEmailDomains.join(", ")} hint="Virgülle ayırın" />
            <Field name="transcriptMaxMb" label="Transkript en fazla (MB)" type="number" min={1} max={10} defaultValue={cfg.transcriptMaxMb} />
            <div className="space-y-1"><span className="text-sm font-medium">Zorunlu yapılacak opsiyonel alanlar</span>{(["github", "portfolio", "experience", "tools", "motivation"] as const).map((k) => <Check key={k} name={`req.${k}`} label={k} defaultChecked={cfg.requiredOptional[k]} />)}</div>
          </fieldset>
          <Field name="customFields" label="Dinamik başvuru alanları (JSON)" as="textarea" rows={3} defaultValue={JSON.stringify(cfg.customFields)} hint='Örn: [{"key":"beden","label":"Tişört bedeni","type":"select","required":true,"options":["S","M","L"]}]' />
          <fieldset className="grid gap-4 md:grid-cols-4"><legend className="mb-2 text-sm font-semibold">Seçim öncelikleri (puan eki)</legend>
            {["1", "2", "3", "4"].map((y) => <Field key={y} name={`bonus${y}`} label={`${y}. sınıf`} type="number" min={0} max={50} defaultValue={cfg.selection.classYearBonus[y] ?? 0} />)}
            <Field name="priorRejectedBonus" label="Önceki yıl reddedilen" type="number" min={0} max={50} defaultValue={cfg.selection.priorRejectedBonus} />
          </fieldset>
          <fieldset className="grid gap-4 md:grid-cols-4"><legend className="mb-2 text-sm font-semibold">Yoklama ve devam</legend>
            <Field name="thresholdPct" label="Devam eşiği (%)" type="number" min={0} max={100} defaultValue={cfg.attendance.thresholdPct} />
            <Field name="warnBelowPct" label="Uyarı eşiği (%)" type="number" min={0} max={100} defaultValue={cfg.attendance.warnBelowPct} />
            <Field name="qrTtl" label="QR geçerlilik (sn)" type="number" min={15} max={600} defaultValue={cfg.attendance.qrTtlSeconds} />
            <div className="space-y-1 pt-6"><Check name="lateCounts" label="Geç katılım devam sayılır" defaultChecked={cfg.attendance.lateCountsAsPresent} /><Check name="excusedCounts" label="Mazeretli devam sayılır" defaultChecked={cfg.attendance.excusedCountsAsPresent} /></div>
          </fieldset>
          <fieldset className="grid gap-4 md:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Takım kuralları</legend>
            <Field name="teamCount" label="Takım sayısı" type="number" min={1} defaultValue={cfg.teams.teamCount} />
            <Field name="ppt" label="Takım başı yazılımcı" type="number" min={0} defaultValue={cfg.teams.programmersPerTeam} />
            <Field name="dpt" label="Takım başı tasarımcı" type="number" min={0} defaultValue={cfg.teams.designersPerTeam} />
          </fieldset>
          <Field name="creativeInputs" label="Yaratıcı girdi türleri (JSON)" as="textarea" rows={3} defaultValue={JSON.stringify(cfg.creativeInputs)} hint='type: "text" | "color" | "sentence"' />
          <fieldset className="grid gap-4 md:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Sertifika ve görünürlük</legend>
            <Field name="certMinPct" label="Katılım belgesi için devam (%)" type="number" min={0} max={100} defaultValue={cfg.certificates.participantMinAttendancePct} />
            <div className="space-y-1 pt-6"><Check name="certReqSubmission" label="Oyun teslimi şartı" defaultChecked={cfg.certificates.requireSubmission} /></div>
            <div className="space-y-1"><Check name="vis.participants" label="Takımları herkese göster" defaultChecked={cfg.visibility.showParticipants} /><Check name="vis.trainings" label="Eğitim programını göster" defaultChecked={cfg.visibility.showTrainings} /><Check name="vis.countdown" label="Geri sayımı göster" defaultChecked={cfg.visibility.showCountdown} /></div>
          </fieldset>
          <Submit>Yapılandırmayı kaydet</Submit>
        </ActionForm>
      </Card>

      <Card title="Görsel tema (sürümlü)">
        <ActionForm action={themeAction}>
          <input type="hidden" name="eventId" value={eid} />
          <div className="grid gap-4 md:grid-cols-5">
            <Field name="primaryColor" label="Ana renk" type="color" defaultValue={ev.activeTheme?.primaryColor ?? "#7c3aed"} />
            <Field name="accentColor" label="Vurgu rengi" type="color" defaultValue={ev.activeTheme?.accentColor ?? "#22d3ee"} />
            <Field name="bgColor" label="Arka plan" type="color" defaultValue={ev.activeTheme?.bgColor ?? "#0b0b14"} />
            <Field name="fontFamily" label="Yazı tipi" as="select" defaultValue={ev.activeTheme?.fontFamily ?? "Space Grotesk"} options={FONT_CHOICES.map((f) => ({ value: f, label: f }))} />
            <Field name="layout" label="Ana sayfa düzeni" as="select" defaultValue={ev.activeTheme?.layout ?? "HERO_LEFT"} options={[{ value: "HERO_LEFT", label: "Sol hizalı" }, { value: "CENTERED", label: "Ortalanmış" }, { value: "SPLIT", label: "İkiye bölünmüş" }]} />
            <Field name="logo" label="Logo" type="file" accept="image/png,image/jpeg,image/webp" />
            <Field name="cover" label="Kapak" type="file" accept="image/png,image/jpeg,image/webp" />
            <Field name="bg" label="Arka plan görseli" type="file" accept="image/png,image/jpeg,image/webp" />
            <div className="pt-7"><Check name="activate" label="Hemen etkinleştir" /></div>
          </div>
          <Submit>Yeni tema sürümü oluştur</Submit>
        </ActionForm>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {themes.map((t) => (
            <div key={t.id} className="rounded-none border border-line p-3">
              <div className="flex items-center justify-between"><span className="text-sm font-medium">Sürüm {t.version}</span>{t.id === ev.activeThemeId && <Badge tone="ok">Aktif</Badge>}</div>
              <div className="mt-2 flex gap-1">{[t.primaryColor, t.accentColor, t.bgColor].map((c) => <span key={c} className="size-6 rounded-none border border-line" style={{ background: /^#[0-9a-f]{6}$/i.test(c) ? c : undefined }} />)}</div>
              <div className="mt-1 text-xs text-muted">{t.fontFamily} · {t.layout} · {fmtDateTime(t.createdAt)}</div>
              {t.logoFileId && <img src={fileUrl(t.logoFileId)!} alt="" className="mt-2 h-8" />}
              <div className="mt-2 flex gap-2">
                <Link href={`/etkinlik/${ev.slug}?tema=${t.id}`} className="text-xs text-brand">Ön izle</Link>
                {t.id !== ev.activeThemeId && <ActionForm action={activateThemeAction} className="space-y-0"><input type="hidden" name="eventId" value={eid} /><input type="hidden" name="themeId" value={t.id} /><button className="text-xs text-brand">Etkinleştir</button></ActionForm>}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Ekip ve roller (etkinlik bazlı)">
        <ActionForm action={assignRoleAction} resetOnSuccess className="grid gap-3 md:grid-cols-4 md:items-end md:space-y-0">
          <input type="hidden" name="eventId" value={eid} />
          <Field name="email" label="E-posta" type="email" required />
          <Field name="name" label="Ad soyad (yeni kullanıcıysa)" />
          <Field name="role" label="Rol" as="select" required options={(["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY"] as const).map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
          <Submit>Rol ata</Submit>
        </ActionForm>
        <div className="mt-4">
          <Table head={["Ad", "E-posta", "Rol", ""]} empty={!roles.length}>
            {roles.map((r) => (
              <tr key={r.id}><Td>{r.user.name}</Td><Td className="text-muted">{r.user.email}</Td><Td><Badge>{ROLE_LABEL[r.role]}</Badge></Td>
                <Td><ActionForm action={revokeRoleAction} className="space-y-0"><input type="hidden" name="eventId" value={eid} /><input type="hidden" name="userId" value={r.user.id} /><input type="hidden" name="role" value={r.role} /><ConfirmButton message="Bu kişinin rolü kaldırılacak.">Kaldır</ConfirmButton></ActionForm></Td></tr>
            ))}
          </Table>
        </div>
      </Card>

      <Card title="Sıkça sorulan sorular">
        <ActionForm action={faqAction}>
          <input type="hidden" name="eventId" value={eid} />
          {[...faq, { q: "", a: "" }, { q: "", a: "" }].map((f, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-[1fr_2fr]">
              <input name="q" aria-label={`Soru ${i + 1}`} defaultValue={f.q} placeholder="Soru" className={inputCls} maxLength={200} />
              <input name="a" aria-label={`Cevap ${i + 1}`} defaultValue={f.a} placeholder="Cevap" className={inputCls} maxLength={2000} />
            </div>
          ))}
          <Submit>SSS kaydet</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
