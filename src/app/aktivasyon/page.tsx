import { ActionForm, Field, Submit } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { activateAction } from "../actions/auth";
import { peekToken } from "@/server/services/auth";

export const metadata = { title: "Hesap aktivasyonu" };
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const valid = await peekToken("ACTIVATION", t);
  return (
    <div className="mx-auto max-w-md">
      <PageHeader eyebrow="Tebrikler 🎉" title="Hesabını etkinleştir" subtitle="Kabul edildin! Şifreni belirle, ardından panelinden katılımını onayla." />
      <Card>
        {!valid ? (
          <p className="text-sm text-danger">Aktivasyon bağlantısı geçersiz, daha önce kullanılmış veya süresi dolmuş. Organizatörden yeni bağlantı isteyin.</p>
        ) : (
          <ActionForm action={activateAction}>
            <input type="hidden" name="t" value={t} />
            <p className="text-sm text-muted">Hesap: <b className="text-fg">{valid.email}</b></p>
            <Field name="password" label="Şifre" type="password" required autoComplete="new-password" hint="En az 10 karakter, harf ve rakam içermeli." />
            <Field name="password2" label="Şifre (tekrar)" type="password" required autoComplete="new-password" />
            <Submit className="w-full">Hesabı etkinleştir</Submit>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
