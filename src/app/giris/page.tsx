import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field, Submit } from "@/components/form";
import { Card } from "@/components/ui";
import { demoLoginAction, loginAction } from "../actions/auth";
import { DEMO_ACCOUNTS, isDemoMode } from "@/server/demo";
import { PixelSprite, type SpriteName } from "@/components/pixel";
import { getActor } from "@/server/auth/session";

export const metadata = { title: "Giriş" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; sifirlandi?: string }> }) {
  const sp = await searchParams;
  if (await getActor()) redirect("/panel");
  return (
    <div className="mx-auto max-w-lg fade-up">
      {isDemoMode() && (
        <section aria-labelledby="demo" className="px-dialog mb-8 p-5">
          <p className="font-pixel text-xs text-accent">DEMO MODU · ŞİFRE GEREKMEZ</p>
          <h2 id="demo" className="mt-1 font-pixel text-xl">Bir karakter seç ve gez</h2>
          <p className="mt-1 text-sm text-muted">Sentetik verilerle dolu örnek hesaplar. Her şeyi görebilirsin; demo hesaplarda yapılan değişiklikler kaydedilmez.</p>
          <div className="mt-4 grid gap-2">
            {Object.entries(DEMO_ACCOUNTS).map(([key, a]) => (
              <ActionForm key={key} action={demoLoginAction} className="space-y-0">
                <input type="hidden" name="rol" value={key} />
                <button type="submit" className="px-btn flex w-full items-center gap-3 bg-elev px-3 py-2 text-left hover:bg-brand/10">
                  <PixelSprite name={a.sprite as SpriteName} size={3} />
                  <span className="flex-1">
                    <span className="block text-sm">{a.label}</span>
                    <span className="block font-sans text-xs text-muted">{a.hint}</span>
                  </span>
                  <span className="text-accent">▶</span>
                </button>
              </ActionForm>
            ))}
          </div>
        </section>
      )}
      <h1 className="mb-1 font-pixel text-3xl tracking-wide">Tekrar hoş geldin <span className="text-gradient">👾</span></h1>
      <p className="mb-6 text-sm text-muted">Katılımcı, eğitmen, jüri ve organizatör girişi.</p>
      {sp.sifirlandi && <p className="mb-4 rounded-none border border-ok/40 bg-ok/10 p-3 text-sm text-ok">Şifreniz sıfırlandı. Yeni şifrenizle giriş yapın.</p>}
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
