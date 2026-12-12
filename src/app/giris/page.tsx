import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field, Submit } from "@/components/form";
import { Card } from "@/components/ui";
import { loginAction } from "../actions/auth";
import { getActor } from "@/server/auth/session";

export const metadata = { title: "Giriş" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; sifirlandi?: string }> }) {
  const sp = await searchParams;
  if (await getActor()) redirect("/panel");
  return (
    <div className="mx-auto max-w-md fade-up">
      <h1 className="mb-1 text-3xl font-semibold tracking-tight">Tekrar hoş geldin <span className="text-gradient">👾</span></h1>
      <p className="mb-6 text-sm text-muted">Katılımcı, eğitmen, jüri ve organizatör girişi.</p>
      {sp.sifirlandi && <p className="mb-4 rounded-xl border border-ok/40 bg-ok/10 p-3 text-sm text-ok">Şifreniz sıfırlandı. Yeni şifrenizle giriş yapın.</p>}
      <Card>
        <ActionForm action={loginAction}>
          <input type="hidden" name="next" value={sp.next ?? "/panel"} />
          <Field name="email" label="E-posta" type="email" required autoComplete="email" />
          <Field name="password" label="Şifre" type="password" required autoComplete="current-password" />
          <Submit className="w-full">Giriş yap</Submit>
        </ActionForm>
        <div className="mt-4 flex justify-between text-sm">
          <Link href="/sifremi-unuttum" className="text-muted hover:text-fg">Şifremi unuttum</Link>
          <Link href="/" className="text-brand">Başvuru yap →</Link>
        </div>
      </Card>
      <p className="mt-4 text-xs text-muted">Başvuru sahipleri şifre gerektirmez: başvuru sayfasından üniversite e-postanıza gelen tek kullanımlık bağlantıyla devam edersiniz.</p>
    </div>
  );
}
