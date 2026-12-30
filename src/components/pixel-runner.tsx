"use client";
/**
 * "Bug Kaçışı": ana sayfadaki küçük piksel koşu oyunu.
 * Kahramanımız Joy, teslim saatine yetişmek için yoldaki bug'ların ve hata bloklarının
 * üzerinden atlar, havadaki altınları toplar. Düşük çözünürlüklü tuvale çizilir ve
 * büyütülerek (image-rendering: pixelated) keskin piksel görünümü elde edilir.
 * Klavye yalnızca oyun alanı odaktayken dinlenir, sayfa kaydırmasını bozmaz.
 */
import { useCallback, useEffect, useRef, useState } from "react";

const H = 72; // mantıksal yükseklik (piksel)
const GROUND = 62;
const GRAVITY = 0.36;
const JUMP_V = -5.6;
const STEP = 1000 / 60;

const PLAYER_RUN = [
  ["...bbbbb...", "..bbbbbbb..", ".bbaaaaabb.", ".bbakaakbb.", ".bbaaaaabb.", "..bbbbbbb..", ".fbbbbbbbf.", "f.bbwwwbb.f", "..bbbbbbb..", "..bb...bb..", ".bb.....bb."],
  ["...bbbbb...", "..bbbbbbb..", ".bbaaaaabb.", ".bbakaakbb.", ".bbaaaaabb.", "..bbbbbbb..", ".fbbbbbbbf.", "f.bbwwwbb.f", "..bbbbbbb..", "...bb.bb...", "...bb.bb..."],
];
const PLAYER_JUMP = ["...bbbbb...", "..bbbbbbb..", ".bbaaaaabb.", ".bbakaakbb.", ".bbaaaaabb.", "f.bbbbbbb.f", ".fbbbbbbbf.", "..bbwwwbb..", "..bbbbbbb..", "..bbb.bbb..", "..........."];
const PLAYER_DEAD = ["...bbbbb...", "..bbbbbbb..", ".bbrrrrrbb.", ".bbrkrrkbb.", ".bbrrrrrbb.", "..bbbbbbb..", ".fbbbbbbbf.", "f.bbwwwbb.f", "..bbbbbbb..", "..bb...bb..", ".bb.....bb."];
const BUG = ["..k...k..", "...k.k...", ".rrrrrrr.", "rrwrrrwrr", "rrkrrrkrr", "rrrrrrrrr", ".r.r.r.r.", "r..r.r..r"];
const BLOCK = ["kkkkkkkk", "krrrrrrk", "krrwwrrk", "krrwwrrk", "krrwwrrk", "krrwwrrk", "krrwwrrk", "krrrrrrk", "krrwwrrk", "krrrrrrk", "kkkkkkkk"];
const COIN = ["..oooo..", ".oyyyyo.", "oyywyyyo", "oywyyyyo", "oyyyyyyo", ".oyyyyo.", "..oooo.."];
const CLOUD = ["...llll....", ".llllllll..", "lllllllllll"];

type Obstacle = { x: number; kind: "bug" | "block" | "double" };
type Coin = { x: number; y: number; taken: boolean };
type State = "idle" | "run" | "over" | "paused";

function drawSprite(ctx: CanvasRenderingContext2D, rows: readonly string[], x: number, y: number, pal: Record<string, string>) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]!;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]!;
      if (ch === ".") continue;
      ctx.fillStyle = pal[ch] ?? "#f0f";
      ctx.fillRect(Math.round(x) + c, Math.round(y) + r, 1, 1);
    }
  }
}

function readPalette(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  return {
    b: v("--brand", "#3d8bff"),
    a: v("--accent", "#22d3ee"),
    f: v("--fg", "#e7eefc"),
    m: v("--muted", "#93a3c3"),
    l: v("--line", "#1a2945"),
    w: "#ffffff",
    k: "#0a1428",
    r: "#ef4444",
    y: "#facc15",
    o: "#b45309",
  };
}

export function PixelRunner() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<State>("idle");
  const [best, setBest] = useState(0);
  const [last, setLast] = useState(0);

  // Oyun durumu: React render'ını tetiklememek için ref içinde
  const g = useRef({
    state: "idle" as State,
    W: 300,
    y: GROUND - PLAYER_JUMP.length,
    vy: 0,
    holding: false,
    speed: 2,
    dist: 0,
    bonus: 0,
    frame: 0,
    obstacles: [] as Obstacle[],
    coins: [] as Coin[],
    clouds: [] as { x: number; y: number }[],
    nextGap: 120,
    pal: null as ReturnType<typeof readPalette> | null,
  });

  const setGameState = useCallback((s: State) => {
    g.current.state = s;
    setState(s);
  }, []);

  const reset = useCallback(() => {
    const s = g.current;
    s.y = GROUND - PLAYER_JUMP.length;
    s.vy = 0;
    s.speed = 2;
    s.dist = 0;
    s.bonus = 0;
    s.frame = 0;
    s.obstacles = [];
    s.coins = [];
    s.nextGap = 90;
  }, []);

  const score = () => Math.floor(g.current.dist / 6) + g.current.bonus;

  const press = useCallback(() => {
    const s = g.current;
    s.holding = true;
    if (s.state === "idle" || s.state === "over") {
      reset();
      setGameState("run");
    } else if (s.state === "paused") {
      setGameState("run");
    }
    if (s.state === "run" && s.y >= GROUND - PLAYER_JUMP.length - 0.01) s.vy = JUMP_V;
  }, [reset, setGameState]);

  const release = useCallback(() => {
    const s = g.current;
    s.holding = false;
    if (s.vy < -2.2) s.vy = -2.2; // kısa basış = alçak zıplama
  }, []);

  useEffect(() => {
    // Rekor yalnızca tarayıcıda okunur (sunucu çıktısıyla uyumsuzluk olmasın diye efekt içinde)
    const id = setTimeout(() => {
      try {
        setBest(Number(localStorage.getItem("bugKacisiRekor")) || 0);
      } catch {}
    }, 0);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext("2d")!;
    const s = g.current;

    const resize = () => {
      const cssW = wrap.clientWidth;
      const scale = cssW < 520 ? 2 : 3;
      s.W = Math.max(160, Math.floor(cssW / scale));
      canvas.width = s.W;
      canvas.height = H;
      canvas.style.width = `${s.W * scale}px`;
      canvas.style.height = `${H * scale}px`;
      if (s.clouds.length === 0) s.clouds = Array.from({ length: 4 }, (_, i) => ({ x: (i * s.W) / 4 + Math.random() * 30, y: 6 + Math.random() * 20 }));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Görünmezken duraklat
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting && s.state === "run") setGameState("paused");
    });
    io.observe(wrap);
    const onVis = () => {
      if (document.hidden && s.state === "run") setGameState("paused");
    };
    document.addEventListener("visibilitychange", onVis);

    const spawn = () => {
      const r = Math.random();
      const kind: Obstacle["kind"] = s.speed > 3 && r > 0.8 ? "double" : r > 0.55 ? "block" : "bug";
      s.obstacles.push({ x: s.W + 4, kind });
      if (Math.random() > 0.5) s.coins.push({ x: s.W + 4 + 34 + Math.random() * 30, y: GROUND - 30 - Math.random() * 12, taken: false });
      s.nextGap = s.speed * 30 + 34 + Math.random() * 90;
    };

    const hitboxes = (o: Obstacle) => {
      if (o.kind === "bug") return [{ x: o.x, y: GROUND - BUG.length, w: BUG[0]!.length, h: BUG.length }];
      if (o.kind === "block") return [{ x: o.x, y: GROUND - BLOCK.length, w: BLOCK[0]!.length, h: BLOCK.length }];
      return [
        { x: o.x, y: GROUND - BUG.length, w: BUG[0]!.length, h: BUG.length },
        { x: o.x + 10, y: GROUND - BUG.length, w: BUG[0]!.length, h: BUG.length },
      ];
    };

    const update = () => {
      if (s.state !== "run") return;
      s.frame++;
      s.speed = Math.min(5.2, s.speed + 0.0009);
      s.dist += s.speed;
      s.vy += GRAVITY * (s.holding || s.vy > 0 ? 1 : 1.6);
      s.y = Math.min(GROUND - PLAYER_JUMP.length, s.y + s.vy);
      if (s.y >= GROUND - PLAYER_JUMP.length) s.vy = 0;

      for (const o of s.obstacles) o.x -= s.speed;
      for (const c of s.coins) c.x -= s.speed;
      for (const c of s.clouds) {
        c.x -= s.speed * 0.25;
        if (c.x < -14) {
          c.x = s.W + Math.random() * 40;
          c.y = 6 + Math.random() * 20;
        }
      }
      s.obstacles = s.obstacles.filter((o) => o.x > -30);
      s.coins = s.coins.filter((c) => c.x > -10 && !c.taken);
      s.nextGap -= s.speed;
      if (s.nextGap <= 0) spawn();

      // Çarpışma (kenarlardan 1-2 piksel tolerans)
      const px = 14 + 2, py = s.y + 1, pw = 7, ph = PLAYER_JUMP.length - 2;
      for (const o of s.obstacles)
        for (const b of hitboxes(o))
          if (px < b.x + b.w - 1 && px + pw > b.x + 1 && py < b.y + b.h && py + ph > b.y + 1) {
            const final = score();
            setLast(final);
            setBest((prev) => {
              const nb = Math.max(prev, final);
              try {
                localStorage.setItem("bugKacisiRekor", String(nb));
              } catch {}
              return nb;
            });
            setGameState("over");
            return;
          }
      for (const c of s.coins)
        if (!c.taken && px < c.x + 8 && px + pw > c.x && py < c.y + 7 && py + ph > c.y) {
          c.taken = true;
          s.bonus += 25;
        }
    };

    const draw = () => {
      if (!s.pal || s.frame % 30 === 0) s.pal = readPalette(wrap);
      const pal = s.pal;
      ctx.clearRect(0, 0, s.W, H);
      // bulutlar
      for (const c of s.clouds) drawSprite(ctx, CLOUD, c.x, c.y, pal);
      // zemin
      ctx.fillStyle = pal.m;
      ctx.fillRect(0, GROUND, s.W, 1);
      ctx.fillStyle = pal.l;
      const off = Math.floor(s.dist) % 12;
      for (let x = -off; x < s.W; x += 12) ctx.fillRect(x, GROUND + 3, 3, 1);
      for (let x = -((Math.floor(s.dist * 0.7) + 5) % 19); x < s.W; x += 19) ctx.fillRect(x, GROUND + 6, 1, 1);
      // altınlar
      for (const c of s.coins) if (!c.taken) drawSprite(ctx, COIN, c.x, c.y + (Math.floor(s.frame / 10) % 2), pal);
      // engeller
      for (const o of s.obstacles) {
        if (o.kind === "block") drawSprite(ctx, BLOCK, o.x, GROUND - BLOCK.length, pal);
        else {
          const legs = Math.floor(s.frame / 6) % 2 ? BUG : BUG.slice(0, -1).concat([".r.r.r.r."]);
          drawSprite(ctx, legs, o.x, GROUND - BUG.length, pal);
          if (o.kind === "double") drawSprite(ctx, legs, o.x + 10, GROUND - BUG.length, pal);
        }
      }
      // oyuncu
      const onGround = s.y >= GROUND - PLAYER_JUMP.length;
      const sprite = s.state === "over" ? PLAYER_DEAD : !onGround ? PLAYER_JUMP : s.state === "run" ? PLAYER_RUN[Math.floor(s.frame / 6) % 2]! : PLAYER_RUN[0]!;
      drawSprite(ctx, sprite, 14, s.y, pal);
      if (scoreRef.current) scoreRef.current.textContent = String(score()).padStart(5, "0");
    };

    let raf = 0;
    let lastT = performance.now();
    let acc = 0;
    const loop = (t: number) => {
      acc += Math.min(100, t - lastT);
      lastT = t;
      while (acc >= STEP) {
        update();
        acc -= STEP;
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [setGameState]);

  const overlay =
    state === "idle" ? "Başlamak için tıkla ya da Space" : state === "over" ? `Bug kazandı! Skor ${last} · tekrar için tıkla` : state === "paused" ? "Duraklatıldı · devam için tıkla" : null;

  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      role="application"
      aria-label="Bug Kaçışı mini oyunu. Zıplamak için Boşluk veya Yukarı ok tuşu, ya da dokunun."
      className="relative select-none overflow-hidden rounded-none border border-line bg-elev/60 outline-none focus-visible:ring-2 focus-visible:ring-accent"
      onPointerDown={(e) => {
        e.currentTarget.focus();
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
          e.preventDefault();
          if (!e.repeat) press();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") release();
      }}
    >
      <div className="pixel-kicker pointer-events-none absolute right-3 top-2 z-10 flex gap-4 text-xs text-muted">
        <span>REKOR {String(best).padStart(5, "0")}</span>
        <span className="text-fg" ref={scoreRef}>00000</span>
      </div>
      <canvas ref={canvasRef} className="pixelated block" />
      {overlay && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="pixel-kicker rounded-none bg-bg/80 px-3 py-1.5 text-sm text-fg shadow-sm">
            {state === "idle" && <span className="pixel-blink mr-1 text-accent">▶</span>}
            {overlay}
          </span>
        </div>
      )}
    </div>
  );
}
