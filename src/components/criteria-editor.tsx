import { inputCls } from "./ui";

/** Dinamik kriter satırları (ad, ağırlık, puan aralığı). Ağırlık toplamı sunucuda 100 olarak doğrulanır. */
export function CriteriaRows({ rows, withMin }: { rows: { name: string; weight: number; minScore?: number; maxScore: number }[]; withMin?: boolean }) {
  const all = [...rows, { name: "", weight: 0, minScore: 0, maxScore: 10 }, { name: "", weight: 0, minScore: 0, maxScore: 10 }];
  return (
    <div className="space-y-2">
      <div className={`grid gap-2 text-xs text-muted ${withMin ? "grid-cols-[2fr_1fr_1fr_1fr]" : "grid-cols-[2fr_1fr_1fr]"}`}><span>Kriter</span><span>Ağırlık (%)</span>{withMin && <span>En düşük</span>}<span>En yüksek</span></div>
      {all.map((r, i) => (
        <div key={i} className={`grid gap-2 ${withMin ? "grid-cols-[2fr_1fr_1fr_1fr]" : "grid-cols-[2fr_1fr_1fr]"}`}>
          <input name="name" defaultValue={r.name} aria-label="Kriter adı" className={inputCls} maxLength={80} />
          <input name="weight" type="number" min={0} max={100} defaultValue={r.weight || ""} aria-label="Ağırlık" className={inputCls} />
          {withMin && <input name="minScore" type="number" min={0} defaultValue={r.minScore ?? 0} aria-label="En düşük puan" className={inputCls} />}
          <input name="maxScore" type="number" min={1} defaultValue={r.maxScore} aria-label="En yüksek puan" className={inputCls} />
        </div>
      ))}
    </div>
  );
}
