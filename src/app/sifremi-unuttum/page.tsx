import { ActionForm, Field, Submit } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { requestResetAction } from "../actions/auth";

export const metadata = { title: "Şifremi unuttum" };
export default function Page() {
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Şifremi unuttum" subtitle="E-postanıza 30 dakika geçerli, tek kullanımlık bir sıfırlama bağlantısı gönderilir." />
      <Card>
        <ActionForm action={requestResetAction}>
          <Field name="email" label="E-posta" type="email" required autoComplete="email" />
          <Submit className="w-full">Bağlantı gönder</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
