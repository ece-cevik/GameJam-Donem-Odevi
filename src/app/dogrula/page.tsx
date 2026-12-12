import { ActionForm, Submit } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { consumeApplicantLinkAction } from "../actions/auth";
import { peekToken } from "@/server/services/auth";

export const metadata = { title: "E-posta doğrulama" };
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; e?: string }> }) {
  const { t = "", e = "" } = await searchParams;
  const valid = await peekToken("EMAIL_LOGIN", t);
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="E-posta doğrulama" />
      <Card>
        {!valid ? (
          <p className="text-sm text-danger">Bağlantı geçersiz, kullanılmış veya süresi dolmuş. Başvuru sayfasından yeni bağlantı isteyin.</p>
        ) : (
          <ActionForm action={consumeApplicantLinkAction}>
            <input type="hidden" name="t" value={t} />
            <input type="hidden" name="e" value={e} />
            <p className="text-sm text-muted"><b className="text-fg">{valid.email}</b> adresini doğrulamak ve başvuruya devam etmek için butona basın.</p>
            <Submit className="w-full">Doğrula ve devam et</Submit>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
