import { CheckCircle2, XCircle } from "lucide-react";
import { Card, PageHeader, inputCls } from "@/components/ui";
import { verifyCertificate } from "@/server/services/certificates";
import { fmtDate } from "@/lib/phase";

export const metadata = { title: "Belge doğrulama" };
export default async function Page({ searchParams }: { searchParams: Promise<{ no?: string }> }) {
  const { no } = await searchParams;
  const r = no ? await verifyCertificate(no) : null;
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Belge doğrulama" subtitle="Belge üzerindeki numarayı girin veya QR kodu okutun." />
      <form className="mb-6 flex gap-2" role="search">
        <label htmlFor="no" className="sr-only">Belge numarası</label>
        <input id="no" name="no" defaultValue={no} placeholder="GJ-2026-XXXXXXXX" className={inputCls} maxLength={30} />
        <button className="h-10 rounded-none bg-brand px-4 text-sm font-medium text-white">Doğrula</button>
      </form>
      {no && (
        <Card>
          {!r ? (
            <p className="flex items-center gap-2 text-danger"><XCircle className="size-5" /> Bu numarayla kayıtlı belge bulunamadı.</p>
          ) : r.valid ? (
            <div>
              <p className="flex items-center gap-2 text-lg font-semibold text-ok"><CheckCircle2 className="size-5" /> Geçerli belge</p>
              <dl className="mt-4 grid grid-cols-[120px_1fr] gap-2 text-sm"><dt className="text-muted">Ad soyad</dt><dd>{r.name}</dd><dt className="text-muted">Belge</dt><dd>{r.title}</dd><dt className="text-muted">Etkinlik</dt><dd>{r.event.name} ({r.event.year})</dd><dt className="text-muted">Tarih</dt><dd>{fmtDate(r.issuedAt)}</dd><dt className="text-muted">No</dt><dd className="font-mono">{r.serial}</dd></dl>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-lg font-semibold text-danger"><XCircle className="size-5" /> Bu belge {fmtDate(r.revokedAt!)} tarihinde iptal edilmiştir ve geçersizdir.</p>
          )}
        </Card>
      )}
    </div>
  );
}
