/** Tek seri yatay çubuk grafik (büyüklük): tek renk, ince çubuk, değerler metin renginde doğrudan etiketli; title ile hover ipucu. */
export function Bars({ data, label, format = (n: number) => String(n) }: { data: Record<string, number>; label: string; format?: (n: number) => string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  if (!entries.length) return <p className="text-sm text-muted">Veri yok.</p>;
  return (
    <figure aria-label={label}>
      <ul className="space-y-2">
        {entries.map(([k, v]) => (
          <li key={k} className="grid grid-cols-[minmax(90px,35%)_1fr_auto] items-center gap-3 text-sm" title={`${k}: ${format(v)}`}>
            <span className="truncate text-muted">{k}</span>
            <span className="h-2.5 rounded-r bg-fg/5"><span className="block h-full rounded-r bg-brand" style={{ width: `${(v / max) * 100}%` }} /></span>
            <span className="tabular-nums">{format(v)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
