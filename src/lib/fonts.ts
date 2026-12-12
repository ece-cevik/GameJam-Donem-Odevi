import { Inter, JetBrains_Mono, Outfit, Pixelify_Sans, Sora, Space_Grotesk } from "next/font/google";

export const space = Space_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-space", display: "swap" });
export const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
export const outfit = Outfit({ subsets: ["latin", "latin-ext"], variable: "--font-outfit", display: "swap" });
export const sora = Sora({ subsets: ["latin", "latin-ext"], variable: "--font-sora", display: "swap" });
export const jetbrains = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-jetbrains", display: "swap" });

export const pixelify = Pixelify_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-pixelify", display: "swap" });

export const fontVars = [space, inter, outfit, sora, jetbrains, pixelify].map((f) => f.variable).join(" ");

export const FONT_VAR: Record<string, string> = {
  "Space Grotesk": "var(--font-space)",
  Inter: "var(--font-inter)",
  Outfit: "var(--font-outfit)",
  Sora: "var(--font-sora)",
  "JetBrains Mono": "var(--font-jetbrains)",
  "Pixelify Sans": "var(--font-pixelify)",
};
