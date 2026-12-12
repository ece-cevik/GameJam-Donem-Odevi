import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Card, PageHeader } from "@/components/ui";
import { getActor } from "@/server/auth/session";
import { checkInAction } from "../actions/training";

export const metadata = { title: "Yoklama" };
/** Mobil uyumlu QR yoklama: QR okutulunca açılır, tek dokunuşla (POST) yoklama verilir */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  if (!(await getActor())) redirect(`/giris?next=${encodeURIComponent(`/yoklama?t=${t}`)}`);
  return (
    <div className="mx-auto max-w-sm">
      <PageHeader title="Yoklama" subtitle="Eğitime katıldığınızı onaylayın." />
      <Card>
        <ActionForm action={checkInAction}>
          <input type="hidden" name="t" value={t} />
          <Submit className="h-14 w-full text-base">✅ Buradayım</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
