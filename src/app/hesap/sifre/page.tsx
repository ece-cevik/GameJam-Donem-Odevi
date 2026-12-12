import { ActionForm, Field, Submit } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { pageUser } from "@/server/auth/authz";
import { db } from "@/server/db";
import { changePasswordAction } from "../../actions/auth";

export const metadata = { title: "Şifre değiştir" };
export default async function Page({ searchParams }: { searchParams: Promise<{ zorunlu?: string }> }) {
  const a = await pageUser({ allowPasswordChange: true });
  const { zorunlu } = await searchParams;
  const user = await db.user.findUniqueOrThrow({ where: { id: a.id }, select: { passwordHash: true } });
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Şifre değiştir" subtitle={zorunlu ? "Geçici şifreyle giriş yaptınız. Devam etmek için yeni şifre belirleyin." : undefined} />
      <Card>
        <ActionForm action={changePasswordAction} resetOnSuccess>
          {user.passwordHash && <Field name="current" label="Mevcut şifre" type="password" required autoComplete="current-password" />}
          <Field name="next" label="Yeni şifre" type="password" required autoComplete="new-password" hint="En az 10 karakter, harf ve rakam içermeli." />
          <Field name="next2" label="Yeni şifre (tekrar)" type="password" required autoComplete="new-password" />
          <Submit className="w-full">Şifreyi güncelle</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
