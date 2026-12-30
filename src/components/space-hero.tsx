"use client";
/**
 * Açılış ekranı: kuzey ışıklı piksel uzay gökyüzü. Ziyaretçi gökyüzüne tıklayıp sürükleyerek
 * piksel piksel boyayabilir (çizimi tarayıcısında saklanır). Alttaki yarım ayın üstünde duran Nova
 * fareye doğru döner; ay da fare hangi yöndeyse o yöne döner, Nova yürüyormuş gibi görünür.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const CELL = 8; // ekranda bir pikselin boyutu (CSS px)
const STORAGE_KEY = "gj-gokyuzu-v1";

export const SKY_COLORS = [
  { name: "Kuzey yeşili", hex: "#22c55e" },
  { name: "Mor", hex: "#a855f7" },
  { name: "Lacivert", hex: "#1e3a8a" },
  { name: "Camgöbeği", hex: "#22d3ee" },
  { name: "Pembe", hex: "#f472b6" },
  { name: "Yıldız beyazı", hex: "#f8fafc" },
] as const;

/* ───── Nova: özgün uzaylı karakter ───── */
// n gövde, N gövde gölgesi, w göz beyazı, a anten ucu, e jetpack, o jetpack alevi
const NOVA = [
  "...a.........a..",
  "...n.........n..",
  "....n.......n...",
  ".....nnnnnnn....",
  "...nnnnnnnnnnn..",
  "..nnnwwwwwwwnnn.",
  ".nnnwwwwwwwwwnnn",
  ".nnwwwwwwwwwwwnn",
  ".nnwwwwwwwwwwwnn",
  ".nnnwwwwwwwwwnnn",
  "..nnnwwwwwwwnnee",
  "n.nnnnnnnnnnnnee",
  "nnnnNNnnnnnNNnee",
  "...nnnnnnnnnn.o.",
  "...NN..NN..NN...",
  "..nnn.nnnn.nnn..",
];
const NOVA_COLORS: Record<string, string> = { n: "#2dd4bf", N: "#0f766e", w: "#f8fafc", a: "#f0abfc", e: "#94a3b8", o: "#fb923c" };
const EYE = { cx: 8, cy: 7.5 };

function Nova({ look, flip, tilt }: { look: { x: number; y: number }; flip: boolean; tilt: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={16 * 6}
      height={16 * 6}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Nova, Game Jam'in uzaylı maskotu"
      style={{ transform: `scaleX(${flip ? -1 : 1}) rotate(${flip ? -tilt : tilt}deg)`, transformOrigin: "50% 100%", transition: "transform 120ms steps(2)" }}
    >
      {NOVA.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={NOVA_COLORS[c]} />)))}
      {/* göz bebeği: fareye doğru kayar */}
      <rect x={EYE.cx - 1 + look.x} y={EYE.cy - 1 + look.y} width={2} height={2} fill="#1e1b4b" />
      <rect x={EYE.cx - 1 + look.x} y={EYE.cy - 1 + look.y} width={0.8} height={0.8} fill="#f8fafc" />
    </svg>
  );
}

type Paint = Map<string, number>;

// Ay: yan yatmış yarım küre. Kraterler ayın kendi kutupsal koordinatlarında: [açı (rad), merkezden uzaklık oranı, yarıçap oranı]
const MOON_CRATERS: [number, number, number][] = [
  [0.3, 0.62, 0.13], [1.1, 0.35, 0.09], [1.9, 0.7, 0.1], [2.6, 0.45, 0.15], [3.3, 0.72, 0.08],
  [3.9, 0.3, 0.11], [4.6, 0.6, 0.14], [5.4, 0.4, 0.08], [5.9, 0.8, 0.07], [0.8, 0.85, 0.06],
];

/** Ayın merkezi ve yarıçapı (piksel hücresi cinsinden) */
const moonGeom = (W: number, H: number) => {
  const R = Math.max(14, Math.round(Math.min(W * 0.4, H * 0.3)));
  const cx = W < 110 ? Math.round(W / 2) : Math.round(W * 0.64);
  return { R, cx, cy: H };
};


export function SpaceHero({ children }: { children: ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const novaRef = useRef<HTMLDivElement>(null);
  const paint = useRef<Paint>(new Map());
  const drawing = useRef<{ on: boolean; last: [number, number] | null }>({ on: false, last: null });
  const [color, setColor] = useState(0); // -1 = silgi
  const [look, setLook] = useState({ x: 0, y: 0, flip: false, tilt: 0 });
  const [count, setCount] = useState(0);
  const [novaPos, setNovaPos] = useState({ left: 0, bottom: 120 });
  const moon = useRef({ angle: 0, target: 0 });

  // Kayıtlı çizimi yükle
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw) as [number, number, number][];
        if (Array.isArray(arr)) for (const [x, y, c] of arr.slice(0, 20000)) if (Number.isInteger(x) && Number.isInteger(y) && c >= 0 && c < SKY_COLORS.length) paint.current.set(`${x},${y}`, c);
        const id = setTimeout(() => setCount(paint.current.size), 0);
        return () => clearTimeout(id);
      }
    } catch {}
  }, []);

  const save = useCallback(() => {
    try {
      const arr = [...paint.current].map(([k, c]) => [...k.split(",").map(Number), c]);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
    } catch {}
    setCount(paint.current.size);
  }, []);

  // Gökyüzü çizimi: yıldızlar + kuzey ışıkları + kullanıcının boyadığı pikseller
  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext("2d")!;
    let W = 0, H = 0;
    let stars: { x: number; y: number; p: number }[] = [];
    const resize = () => {
      W = Math.ceil(wrap.clientWidth / CELL);
      H = Math.ceil(wrap.clientHeight / CELL);
      canvas.width = W;
      canvas.height = H;
      canvas.style.width = `${W * CELL}px`;
      canvas.style.height = `${H * CELL}px`;
      const g = moonGeom(W, H);
      setNovaPos({ left: g.cx * CELL - 48, bottom: (g.R - 1) * CELL - (H * CELL - wrap.clientHeight) });
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      stars = Array.from({ length: Math.round((W * H) / 45) }, () => ({ x: Math.floor(rnd() * W), y: Math.floor(rnd() * H * 0.8), p: rnd() * 6.28 }));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const AUR = ["#22c55e", "#2dd4bf", "#22d3ee", "#818cf8", "#a855f7"];
    let raf = 0, last = 0;
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame);
      if (ms - last < 66) return; // ~15 fps: piksel sanata uygun, pil dostu
      last = ms;
      const t = reduce ? 0 : ms / 1000;
      ctx.clearRect(0, 0, W, H);
      // yıldızlar
      for (const s of stars) {
        const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.3 + s.p));
        ctx.fillStyle = `rgba(248,250,252,${a.toFixed(2)})`;
        ctx.fillRect(s.x, s.y, 1, 1);
      }
      // kuzey ışıkları: iki dalgalı perde, kademeli (piksel) saydamlık
      for (let band = 0; band < 2; band++) {
        for (let x = 0; x < W; x++) {
          const base = H * (0.22 + band * 0.14);
          const cy = base + Math.sin(x * 0.07 + t * 0.7 + band * 2) * H * 0.07 + Math.sin(x * 0.023 - t * 0.4) * H * 0.05;
          const len = Math.round(H * (0.16 + 0.06 * Math.sin(x * 0.05 + t + band)));
          for (let i = 0; i < len; i++) {
            const y = Math.round(cy - len / 2 + i);
            if (y < 0 || y >= H) continue;
            const k = i / len; // 0 üst → 1 alt
            const alpha = Math.round((Math.sin(k * Math.PI) * (0.55 - band * 0.18)) * 5) / 5 * (0.6 + 0.4 * Math.sin(x * 0.11 + t * 1.7 + band));
            if (alpha <= 0.05) continue;
            ctx.globalAlpha = alpha * 0.5; // soluk: odak yazılarda kalsın
            ctx.fillStyle = AUR[Math.min(AUR.length - 1, Math.floor((1 - k) * AUR.length + band))]!;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.globalAlpha = 1;
      // kullanıcının pikselleri (ay yüzeyinin altında kalanlar ayla örtülür)
      for (const [k, c] of paint.current) {
        const [x, y] = k.split(",").map(Number) as [number, number];
        if (x < W && y < H) {
          ctx.fillStyle = SKY_COLORS[c]!.hex;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // ay: dönen yarım küre (her piksel ayın kendi koordinatına çevrilip boyanır)
      const m = moon.current;
      m.angle += (m.target - m.angle) * (reduce ? 1 : 0.12);
      const { R, cx, cy } = moonGeom(W, H);
      const ca = Math.cos(-m.angle), sa = Math.sin(-m.angle);
      for (let y = Math.max(0, cy - R); y < H; y++) {
        for (let x = cx - R; x <= cx + R; x++) {
          const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
          const d = Math.hypot(dx, dy);
          if (d > R) continue;
          // ışık sabit (sol üst), kraterler ayla birlikte döner
          let col = d > R - 1.2 && dy < -R * 0.25 ? "#ece8f8" : (dx * 0.6 + dy) / R > 0.15 ? "#b3abd3" : "#cfc9e6";
          const rx = dx * ca - dy * sa, ry = dx * sa + dy * ca;
          for (const [a, rho, rr] of MOON_CRATERS) {
            const kx = Math.cos(a) * rho * R, ky = Math.sin(a) * rho * R;
            const cd = Math.hypot(rx - kx, ry - ky), cr = rr * R;
            if (cd < cr) { col = cd > cr - 1 ? "#e2ddf3" : "#8f88b0"; break; }
          }
          ctx.fillStyle = col;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Nova ay dönerken yürüyor gibi zıplar
      const nv = novaRef.current;
      if (nv) nv.style.transform = Math.abs(m.target - m.angle) > 0.01 && !reduce ? `translateY(${Math.round(ms / 90) % 2 ? -4 : 0}px)` : "";
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const cellAt = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [Math.floor((e.clientX - r.left) / CELL), Math.floor((e.clientY - r.top) / CELL)] as [number, number];
  };
  const put = (x: number, y: number) => {
    if (x < 0 || y < 0 || x > 1000 || y > 1000) return;
    const k = `${x},${y}`;
    if (color < 0) paint.current.delete(k);
    else if (paint.current.size < 20000) paint.current.set(k, color);
  };
  const line = (a: [number, number], b: [number, number]) => {
    // Bresenham: hızlı sürüklemede boşluk kalmasın
    let [x0, y0] = a;
    const [x1, y1] = b;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let i = 0; i < 400; i++) {
      put(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  };

  // Nova fareye döner
  const onMove = (e: React.PointerEvent) => {
    const n = novaRef.current;
    if (n) {
      const r = n.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.45);
      const flip = dx < 0;
      const ax = Math.abs(dx), d = Math.hypot(dx, dy) || 1;
      const nx = Math.round((ax / d) * 2.4) ; // bebek, gövde çevrildiği için hep "ileri" bakar
      const ny = Math.max(-2, Math.min(2, Math.round((dy / d) * 2.2)));
      const tilt = Math.max(-8, Math.min(8, Math.round((dy / d) * -2) * 4));
      setLook((p) => (p.x === nx && p.y === ny && p.flip === flip && p.tilt === tilt ? p : { x: Math.min(2, nx), y: ny, flip, tilt }));
      // fare sağa giderse ay sola döner: Nova o yöne yürüyormuş gibi görünür
      const w = wrapRef.current?.clientWidth ?? 1000;
      moon.current.target = -(dx / (w / 2)) * Math.PI;
    }
    if (drawing.current.on) {
      const c = cellAt(e);
      if (drawing.current.last) line(drawing.current.last, c);
      drawing.current.last = c;
    }
  };

  return (
    <section
      ref={wrapRef}
      onPointerMove={onMove}
      className="relative -mt-8 ml-[calc(50%-50vw)] min-h-[calc(100dvh-56px)] w-screen select-none overflow-hidden bg-[#070514] text-[#ece9ff]"
    >
      {/* uzay degradesi */}
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(80rem_40rem_at_20%_0%,#2e1065_0%,transparent_60%),radial-gradient(60rem_30rem_at_90%_10%,#1e3a8a_0%,transparent_60%)]" />
      <canvas
        ref={canvasRef}
        aria-label="Boyanabilir gökyüzü: tıklayıp sürükleyerek piksel boya"
        className="pixelated absolute inset-0 cursor-crosshair touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = { on: true, last: cellAt(e) };
          put(...drawing.current.last!);
        }}
        onPointerUp={() => {
          drawing.current = { on: false, last: null };
          save();
        }}
        onPointerCancel={() => {
          drawing.current = { on: false, last: null };
          save();
        }}
      />

      <div ref={novaRef} className="pointer-events-none absolute" style={{ left: novaPos.left, bottom: novaPos.bottom }}>
        <Nova look={{ x: look.x, y: look.y }} flip={look.flip} tilt={look.tilt} />
      </div>

      {/* içerik (metin boyamayı engellemesin diye yalnızca düğmeler tıklanabilir) */}
      <div className="dark pointer-events-none relative mx-auto flex min-h-[calc(100dvh-56px)] max-w-7xl flex-col justify-center px-6 pb-[200px] pt-12 md:px-10">
        {children}
      </div>

      {/* renk paleti */}
      <div className="absolute right-3 top-1/2 z-10 -translate-y-1/2 md:right-6">
        <div role="toolbar" aria-label="Gökyüzü boyama renkleri" className="flex flex-col gap-2 border-2 border-[#ece9ff]/30 bg-[#110d26]/85 p-2 shadow-[4px_4px_0_0_#000]">
          <span className="font-pixel text-[10px] text-[#a39cc7]">BOYA</span>
          {SKY_COLORS.map((c, i) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setColor(i)}
              aria-label={c.name}
              aria-pressed={color === i}
              title={c.name}
              className={["size-8 border-2", color === i ? "border-white outline-2 outline-offset-2 outline-[#38bdf8]" : "border-black/40"].join(" ")}
              style={{ background: c.hex }}
            />
          ))}
          <button type="button" onClick={() => setColor(-1)} aria-pressed={color === -1} title="Silgi" className={["grid size-8 place-items-center border-2 bg-[#2a2350] font-pixel text-xs", color === -1 ? "border-white outline-2 outline-offset-2 outline-[#38bdf8]" : "border-black/40"].join(" ")}>
            ⌫
          </button>
          <button
            type="button"
            onClick={() => {
              paint.current.clear();
              save();
            }}
            title="Tümünü temizle"
            className="border-2 border-black/40 bg-[#2a2350] px-1 py-0.5 font-pixel text-[10px]"
          >
            SİL
          </button>
          <span className="text-center font-pixel text-[10px] text-[#a39cc7]" aria-live="polite">{count}px</span>
        </div>
      </div>
      <p className="pointer-events-none absolute bottom-3 left-4 hidden font-pixel text-xs text-[#a39cc7] md:block">
        Gökyüzüne tıkla, sürükle, kendi kuzey ışığını çiz ✦
      </p>
    </section>
  );
}
