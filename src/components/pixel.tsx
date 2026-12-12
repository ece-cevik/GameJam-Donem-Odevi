/**
 * Piksel sanat süslemeleri. Sprite'lar karakter ızgarasıyla tanımlanır ve
 * crispEdges SVG dikdörtgenlerine dönüştürülür; renkler tema değişkenlerinden gelir,
 * böylece açık ve koyu temada otomatik uyum sağlar.
 */
import type { CSSProperties } from "react";

export const PIXEL_COLORS: Record<string, string> = {
  b: "var(--brand)",
  a: "var(--accent)",
  f: "var(--fg)",
  m: "var(--muted)",
  w: "#ffffff",
  y: "#facc15",
  o: "#b45309",
  r: "#ef4444",
  k: "#0a1428",
};

export const SPRITES = {
  coin: ["..oooo..", ".oyyyyo.", "oyywyyyo", "oywyyyyo", "oywyyyyo", "oyyyyyyo", ".oyyyyo.", "..oooo.."],
  heart: [".rr.rr.", "rrwrrrr", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."],
  star: ["...a...", "...a...", "..aaa..", "aaaaaaa", ".aaaaa.", "..a.a..", ".a...a."],
  controller: ["..bbbbbbbb..", ".bbbbbbbbbb.", "bbwbbbbbbybb", "bwwwbbbbybrb", "bbwbbbbbbybb", "bbbbbbbbbbbb", "bbbb....bbbb", ".bb......bb."],
  bug: ["..k...k..", "...k.k...", ".rrrrrrr.", "rrwrrrwrr", "rrkrrrkrr", "rrrrrrrrr", ".r.r.r.r.", "r..r.r..r"],
  sword: [".......ww", "......wfw", ".....wfw.", "....wfw..", ".o.wfw...", "..ofw....", "..yo.....", ".y..o....", "y........"],
} as const;

export type SpriteName = keyof typeof SPRITES;

export function PixelSprite({ name, size = 4, className, style, title }: { name: SpriteName; size?: number; className?: string; style?: CSSProperties; title?: string }) {
  const rows = SPRITES[name];
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  return (
    <svg
      width={w * size}
      height={h * size}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={className}
      style={style}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {rows.flatMap((row, y) =>
        [...row].map((c, x) => (c === "." || c === " " ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={PIXEL_COLORS[c] ?? "currentColor"} />)),
      )}
    </svg>
  );
}

/** Piksel stilinde ilerleme / can çubuğu */
export function PixelBar({ value, max = 10, label }: { value: number; max?: number; label?: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={label} role={label ? "img" : undefined}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < value ? "size-2.5 bg-brand" : "size-2.5 bg-line"} />
      ))}
    </div>
  );
}
