import Link from "next/link";
import { loadPanel } from "@/server/panel";
import { themeStyle } from "@/components/event-theme";
import { Badge } from "@/components/ui";
import { eventPhase, PHASE_LABEL, ROLE_LABEL } from "@/lib/phase";

type Item = { href: string; label: string; show: boolean };

export default async function PanelLayout({ children, params }: { children: React.ReactNode; params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const { event, roles, isOrg, has } = await loadPanel(eid);
  const base = `/panel/${eid}`;
  const groups: { title: string; items: Item[] }[] = [
    {
      title: "Genel",
      items: [
        { href: base, label: "Özet", show: true },
        { href: `${base}/duyurular`, label: "Duyurular", show: true },
        { href: `${base}/egitimler`, label: "Eğitimler", show: has("PARTICIPANT", "INSTRUCTOR", "ASSISTANT") },
        { href: `${base}/yaratici`, label: "Yaratıcı girdiler", show: has("PARTICIPANT") },
        { href: `${base}/takim`, label: "Takımım & teslim", show: roles.has("PARTICIPANT") },
        { href: `${base}/destek`, label: "Destek talepleri", show: has("INSTRUCTOR", "ASSISTANT") },
        { href: `${base}/ucretler`, label: isOrg ? "Ücret & hakediş" : "Hakedişlerim", show: has("INSTRUCTOR", "ASSISTANT") },
        { href: `${base}/juri`, label: "Jüri", show: has("JURY") },
        { href: `${base}/medya`, label: "Medya", show: true },
        { href: `${base}/sertifikalar`, label: "Belgeler", show: true },
      ],
    },
    {
      title: "Organizasyon",
      items: [
        { href: `${base}/ayarlar`, label: "Etkinlik ayarları", show: isOrg },
        { href: `${base}/basvurular`, label: "Başvurular & seçim", show: isOrg },
        { href: `${base}/takimlar`, label: "Takım oluşturma", show: isOrg },
        { href: `${base}/jam`, label: "Game Jam yönetimi", show: isOrg },
        { href: `${base}/sonuclar`, label: "Sonuçlar & ödüller", show: isOrg },
        { href: `${base}/kaynaklar`, label: "Sponsor, bütçe, kaynak", show: isOrg },
        { href: `${base}/raporlar`, label: "Raporlar", show: isOrg },
        { href: `${base}/eposta`, label: "E-posta durumu", show: isOrg },
        { href: `${base}/denetim`, label: "Denetim kayıtları", show: isOrg },
      ],
    },
  ];
  return (
    <div style={themeStyle(event.activeTheme)} className="grid gap-6 font-sans lg:grid-cols-[230px_1fr]">
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="glass mb-3 rounded-none p-4">
          <Link href={`/etkinlik/${event.slug}`} className="text-sm font-semibold hover:text-brand">{event.name}</Link>
          <div className="mt-2 flex flex-wrap gap-1"><Badge tone="brand">{PHASE_LABEL[eventPhase(event)]}</Badge>{[...roles].map((r) => <Badge key={r}>{ROLE_LABEL[r]}</Badge>)}</div>
        </div>
        <nav aria-label="Panel menüsü" className="glass rounded-none p-2">
          {groups.map((g) => {
            const items = g.items.filter((i) => i.show);
            if (!items.length) return null;
            return (
              <div key={g.title} className="mb-2 last:mb-0">
                <div className="px-3 py-1 text-[11px] uppercase tracking-wider text-muted">{g.title}</div>
                {items.map((i) => <Link key={i.href} href={i.href} className="block rounded-none px-3 py-1.5 text-sm hover:bg-brand/10 hover:text-brand">{i.label}</Link>)}
              </div>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
