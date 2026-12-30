/**
 * Ana sayfa kahraman alanının piksel manzarası: tepeler, ağaçlar, Teknokent kulesi,
 * kayan bulutlar; açık temada güneş, koyu temada ay ve yıldızlar. Tamamen dekoratiftir.
 */
import { PIXEL_COLORS, PixelSprite, SPRITES } from "./pixel";

const JOY = SPRITES.joy;

const W = 192;
const H = 34;

function hill(seed: number, base: number, amp: number, period: number) {
  const cols: number[] = [];
  for (let x = 0; x < W; x++) cols.push(Math.round(base + amp * Math.sin((x + seed) / period) + (amp / 3) * Math.sin((x + seed * 2) / (period / 2.7))));
  return cols;
}

export function PixelScene() {
  const back = hill(7, 15, 4, 17);
  const front = hill(31, 7, 2, 11);
  // Kule: x=140..154
  const tower = { x: 150, w: 14, h: 18 };
  const windows: [number, number][] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) windows.push([tower.x + 2 + c * 4, H - front[tower.x]! - tower.h + 4 + r * 4]);
  const stars = [[12, 6], [30, 14], [52, 4], [70, 11], [96, 7], [118, 3], [128, 15], [170, 6], [184, 13], [160, 2]] as const;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* gökyüzü */}
      <div className="absolute inset-0 bg-gradient-to-b from-sky-300/50 via-sky-100/40 to-transparent dark:from-[#0b1a3a] dark:via-[#081229]/70 dark:to-transparent" />
      {/* güneş / ay */}
      <PixelSprite name="sun" size={6} className="absolute right-[10%] top-8 dark:hidden" />
      <PixelSprite name="moon" size={6} className="absolute right-[10%] top-8 hidden dark:block" />
      {/* bulutlar */}
      <PixelSprite name="cloud" size={6} className="px-cloud absolute left-0 top-10 opacity-90 dark:opacity-25" />
      <PixelSprite name="cloud" size={4} className="px-cloud-slow absolute left-[-30%] top-28 opacity-80 dark:opacity-20" />
      {/* yıldızlar (yalnızca koyu tema) */}
      <svg viewBox="0 0 192 60" preserveAspectRatio="xMidYMin slice" shapeRendering="crispEdges" className="absolute inset-0 hidden size-full dark:block">
        {stars.map(([x, y], i) => (
          <rect key={i} x={x} y={y} width={0.6} height={0.6} fill="#e2e8f0" className={i % 3 === 0 ? "px-twinkle" : undefined} />
        ))}
      </svg>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" className="absolute inset-x-0 bottom-0 h-[150px] w-full md:h-[200px]">
        {/* arka tepeler */}
        {back.map((h, x) => (
          <rect key={`b${x}`} x={x} y={H - h} width={1.05} height={h} className="fill-[#93c5fd] dark:fill-[#12305f]" />
        ))}
        {/* kule */}
        <rect x={tower.x} y={H - front[tower.x]! - tower.h} width={tower.w} height={tower.h} className="fill-[#1e3a8a] dark:fill-[#0f1f44]" />
        <rect x={tower.x + 6} y={H - front[tower.x]! - tower.h - 6} width={1} height={6} className="fill-[#1e3a8a] dark:fill-[#334155]" />
        <rect x={tower.x + 7} y={H - front[tower.x]! - tower.h - 6} width={4} height={3} fill="#22d3ee" />
        {windows.map(([x, y], i) => (
          <rect key={`w${i}`} x={x} y={y} width={2} height={2} className={i % 4 === 1 ? "fill-[#facc15]" : "fill-[#bfdbfe] dark:fill-[#facc15]"} />
        ))}
        {/* ön tepeler (çimen + toprak kenarı) */}
        {front.map((h, x) => (
          <g key={`f${x}`}>
            <rect x={x} y={H - h} width={1.05} height={h} className="fill-[#22c55e] dark:fill-[#166534]" />
            <rect x={x} y={H - h + 2} width={1.05} height={h} className="fill-[#16a34a] dark:fill-[#14532d]" />
          </g>
        ))}
        {/* ağaçlar */}
        {[14, 58, 118, 182].map((x) => (
          <g key={`t${x}`} transform={`translate(${x} ${H - front[x]! - 9})`}>
            <rect x={3} y={6} width={2} height={3} fill="#92400e" />
            <rect x={1} y={1} width={6} height={5} className="fill-[#15803d] dark:fill-[#14532d]" />
            <rect x={2} y={0} width={4} height={1} className="fill-[#15803d] dark:fill-[#14532d]" />
            <rect x={0} y={2} width={8} height={3} className="fill-[#15803d] dark:fill-[#14532d]" />
          </g>
        ))}
        {/* Joy tepede */}
        <g transform={`translate(96 ${H - front[100]! - 11})`}>
          {JOY.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`j${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={PIXEL_COLORS[c]} />)))}
        </g>
      </svg>
    </div>
  );
}
