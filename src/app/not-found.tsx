import { ButtonLink } from "@/components/ui";
import { PixelSprite } from "@/components/pixel";

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-lg place-items-center gap-5 py-20 text-center">
      <div className="flex items-end gap-3">
        <PixelSprite name="bug" size={6} className="pixel-float" />
        <PixelSprite name="bug" size={4} className="pixel-float-slow" />
      </div>
      <p className="pixel-kicker text-5xl text-brand">404</p>
      <h1 className="pixel-kicker text-xl">LEVEL NOT FOUND</h1>
      <p className="text-muted">Aradığın sayfa yok ya da görme yetkin bulunmuyor. Bir bug onu yemiş olabilir.</p>
      <ButtonLink href="/">Ana sayfaya dön</ButtonLink>
    </div>
  );
}
