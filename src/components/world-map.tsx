"use client";
/** Süreç haritası: başvurudan Demo Day'e beş seviye. Bir seviyeye basınca diyalog kutusunda ayrıntı açılır. */
import { useState } from "react";
import { PixelSprite, type SpriteName } from "./pixel";

export type MapNode = { key: string; label: string; date: string; text: string; bullets: string[]; state: "done" | "current" | "locked"; sprite: SpriteName };

export function WorldMap({ nodes }: { nodes: MapNode[] }) {
  const initial = Math.max(0, nodes.findIndex((n) => n.state === "current"));
  const [sel, setSel] = useState(initial);
  const n = nodes[sel]!;
  return (
    <div className="glass relative overflow-hidden p-5 md:p-8">
      {/* yol */}
      <ol className="relative grid grid-cols-5 items-end gap-2" role="tablist" aria-label="Etkinlik süreci">
        <div aria-hidden className="absolute left-[10%] right-[10%] top-[38px] h-0 border-t-4 border-dashed border-line md:top-[46px]" />
        {nodes.map((node, i) => {
          const active = i === sel;
          return (
            <li key={node.key} className="relative flex flex-col items-center">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="harita-detay"
                onClick={() => setSel(i)}
                className={[
                  "px-btn relative grid size-[76px] place-items-center md:size-[92px]",
                  node.state === "done" ? "bg-ok/20" : node.state === "current" ? "bg-brand text-white" : "bg-elev opacity-80",
                  active ? "outline-4 outline-offset-4 outline-accent" : "",
                ].join(" ")}
              >
                <PixelSprite name={node.sprite} size={4} />
                {node.state === "done" && <span className="absolute -right-2 -top-2 bg-ok px-1 font-pixel text-[10px] text-white">✓</span>}
                {node.state === "current" && <span className="pixel-float absolute -top-9 left-1/2 -translate-x-1/2"><PixelSprite name="joy" size={2} /></span>}
              </button>
              <span className="mt-3 text-center font-pixel text-[11px] leading-tight text-muted md:text-sm">
                <span className="block text-accent">LVL {i + 1}</span>
                {node.label}
              </span>
            </li>
          );
        })}
      </ol>
      <div id="harita-detay" role="tabpanel" aria-live="polite" className="px-dialog mt-8 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-pixel text-lg">
            {n.label} {n.state === "current" && <span className="ml-2 bg-brand px-1.5 text-xs text-white">ŞU AN BURADAYIZ</span>}
          </h3>
          <span className="font-pixel text-xs text-muted">{n.date}</span>
        </div>
        <p className="mt-2 text-sm text-muted">{n.text}</p>
        <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-3">
          {n.bullets.map((b) => (
            <li key={b} className="flex gap-2"><span className="font-pixel text-accent">▸</span>{b}</li>
          ))}
        </ul>
        <span aria-hidden className="pixel-blink absolute bottom-2 right-3 font-pixel text-accent">▼</span>
      </div>
    </div>
  );
}
