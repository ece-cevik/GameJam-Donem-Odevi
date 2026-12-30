"use client";
/** "Karakterini seç": platformdaki rollerin her biri kendi ekranını, yeteneklerini ve istatistiklerini gösterir. */
import { useState } from "react";
import { PixelSprite, type SpriteName } from "./pixel";

type Hero = { key: string; name: string; sprite: SpriteName; tagline: string; stats: [string, number][]; abilities: string[] };

const HEROES: Hero[] = [
  {
    key: "katilimci",
    name: "Katılımcı",
    sprite: "participant",
    tagline: "Kodlar, çizer, 48 saatte oyun çıkarır.",
    stats: [["Kod", 8], ["Tasarım", 6], ["Takım", 9]],
    abilities: ["Üniversite e-postasıyla başvur, durumunu izle", "QR ile eğitim yoklamasına katıl", "Takım panosu, görevler ve devlog", "Oyun sürümü yükle, tarayıcıda oynat"],
  },
  {
    key: "organizator",
    name: "Organizatör",
    sprite: "organizer",
    tagline: "Bütün haritayı gören oyun ustası.",
    stats: [["Planlama", 10], ["Kontrol", 9], ["Uyku", 2]],
    abilities: ["Ağırlıklı puanla başvuru seçimi, asil/yedek", "Dengeli takım üretimi (2 yazılımcı + 1 tasarımcı)", "Tema, süre uzatma, duyurular", "Raporlar: Excel, CSV, PDF"],
  },
  {
    key: "egitmen",
    name: "Eğitmen",
    sprite: "instructor",
    tagline: "Unity'den piksel sanata, yeteneği aktarır.",
    stats: [["Bilgi", 10], ["Sabır", 8], ["Kahve", 7]],
    abilities: ["Eğitim materyali ve soru-cevap", "Süreli QR ile yoklama", "Destek taleplerine yanıt", "Yalnızca kendi hakedişini görür"],
  },
  {
    key: "juri",
    name: "Jüri",
    sprite: "jury",
    tagline: "Demo Day'in son boss'u.",
    stats: [["Adalet", 10], ["Dikkat", 9], ["Merhamet", 5]],
    abilities: ["Oyunları güvenli alanda oynar", "Kriter bazlı, bağımsız puanlama", "Onaydan sonra puan kilitlenir", "Başka jürinin puanını göremez"],
  },
];

export function CharacterSelect() {
  const [sel, setSel] = useState(0);
  const h = HEROES[sel]!;
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">
      <div className="grid grid-cols-2 gap-3" role="tablist" aria-label="Roller">
        {HEROES.map((x, i) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={i === sel}
            onClick={() => setSel(i)}
            className={["px-btn flex flex-col items-center gap-2 p-4", i === sel ? "bg-brand text-white" : "bg-elev hover:bg-brand/10"].join(" ")}
          >
            <PixelSprite name={x.sprite} size={5} className={i === sel ? "pixel-float" : undefined} />
            <span className="text-sm">{x.name}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="px-dialog p-5">
        <p className="font-pixel text-xs text-accent">PLAYER SELECT</p>
        <h3 className="font-pixel text-2xl">{h.name}</h3>
        <p className="text-sm text-muted">{h.tagline}</p>
        <dl className="mt-4 space-y-2">
          {h.stats.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[90px_1fr] items-center gap-3">
              <dt className="font-pixel text-xs text-muted">{k}</dt>
              <dd className="flex gap-1" aria-label={`${k}: 10 üzerinden ${v}`}>
                {Array.from({ length: 10 }, (_, i) => (
                  <span key={i} className={i < v ? "h-3 flex-1 bg-brand" : "h-3 flex-1 bg-line"} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 font-pixel text-xs text-muted">YETENEKLER</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {h.abilities.map((a) => (
            <li key={a} className="flex gap-2"><span className="font-pixel text-accent">★</span>{a}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
