"use client";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDark(document.documentElement.classList.contains("dark")));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <button
      type="button"
      aria-label={dark ? "Açık temaya geç" : "Koyu temaya geç"}
      className="inline-flex size-9 items-center justify-center rounded-none hover:bg-fg/5"
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", next);
        try { localStorage.setItem("theme", next ? "dark" : "light"); } catch {}
        setDark(next);
      }}
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

export function Countdown({ to, label }: { to: string; label: string }) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  const diff = Math.max(0, target - (now ?? target));
  const parts = [
    ["gün", Math.floor(diff / 864e5)],
    ["saat", Math.floor((diff / 36e5) % 24)],
    ["dk", Math.floor((diff / 6e4) % 60)],
    ["sn", Math.floor((diff / 1e3) % 60)],
  ] as const;
  return (
    <div aria-label={label}>
      <div className="mb-2 font-pixel text-xs uppercase tracking-[.2em] text-muted">{label}</div>
      <div className="flex gap-2" aria-live="off">
        {parts.map(([u, v]) => (
          <div key={u} className="glass min-w-16 px-3 py-2 text-center">
            <div className="font-pixel text-3xl tabular-nums text-brand">{now === null ? "--" : String(v).padStart(2, "0")}</div>
            <div className="font-pixel text-[10px] uppercase tracking-wider text-muted">{u}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Organizatör ekranında süreli QR: süresi dolmadan yeni kod alır */
export function LiveQr({ trainingId }: { trainingId: string }) {
  const [data, setData] = useState<{ svg: string; exp: number; ttl: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const r = await fetch(`/api/qr/${encodeURIComponent(trainingId)}`, { cache: "no-store" });
        if (!r.ok) throw new Error();
        const j = await r.json();
        setData(j);
        setErr(null);
        timer = setTimeout(load, Math.max(5, j.ttl / 2) * 1000);
      } catch {
        setErr("QR alınamadı");
        timer = setTimeout(load, 5000);
      }
    };
    load();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(timer); clearInterval(t); };
  }, [trainingId]);
  if (err) return <p className="text-danger">{err}</p>;
  if (!data) return <p className="text-muted">Yükleniyor…</p>;
  return (
    <div className="text-center">
      {/* SVG sunucuda qrcode kütüphanesiyle üretilir; kullanıcı girdisi içermez */}
      <img src={`data:image/svg+xml;utf8,${encodeURIComponent(data.svg)}`} alt="Yoklama QR kodu" className="mx-auto w-full max-w-sm rounded-none bg-white p-4" />
      <p className="mt-3 text-sm text-muted">Kod {Math.max(0, Math.round((data.exp - now) / 1000))} sn sonra yenilenir</p>
    </div>
  );
}

export function AutoRefresh({ seconds }: { seconds: number }) {
  useEffect(() => {
    const t = setInterval(() => window.location.reload(), seconds * 1000);
    return () => clearInterval(t);
  }, [seconds]);
  return null;
}
