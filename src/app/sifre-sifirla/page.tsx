import { ActionForm, Field, Submit } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { resetAction } from "../actions/auth";
import { peekToken } from "@/server/services/auth";

export const metadata = { title: "Şifre sıfırla" };
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const valid = await peekToken("PASSWORD_RESET", t);
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Yeni şifre belirle" />
      <Card>
        {!valid ? (
          <p className="text-sm text-danger">Bağlantı geçersiz, kullanılmış veya süresi dolmuş. Lütfen yeni bağlantı isteyin.</p>
        ) : (
          <ActionForm action={resetAction}>
            <input type="hidden" name="t" value={t} />
            <Field name="password" label="Yeni şifre" type="password" required autoComplete="new-password" hint="En az 10 karakter, harf ve rakam içermeli." />
            <Field name="password2" label="Yeni şifre (tekrar)" type="password" required autoComplete="new-password" />
            <Submit className="w-full">Şifreyi kaydet</Submit>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
