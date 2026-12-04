import type { CSSProperties } from "react";

export const COVERS: Record<string, string> = {
  dawn: "linear-gradient(120deg,#ffd9a8 0%,#f7b7a3 48%,#e9a0b3 100%)",
  mist: "linear-gradient(120deg,#cfe2f3 0%,#a8c8e6 50%,#8fb4da 100%)",
  moss: "linear-gradient(120deg,#d3e3cd 0%,#b3cdaa 50%,#93b58c 100%)",
  dusk: "linear-gradient(120deg,#ded4f0 0%,#c3b4e2 50%,#a795cf 100%)",
  sand: "linear-gradient(120deg,#f0e2c8 0%,#ddc9a4 50%,#c9b087 100%)",
  ink: "linear-gradient(120deg,#2f2f2f 0%,#454545 52%,#5c5c5c 100%)",
  sky: "linear-gradient(120deg,#dff0ff 0%,#b8dcf8 50%,#8ec5ef 100%)",
  peach: "linear-gradient(120deg,#ffe3d3 0%,#ffc2b3 50%,#f5a3a8 100%)",
  lime: "linear-gradient(120deg,#eef7cf 0%,#d4e9a3 50%,#b4d47f 100%)",
  sea: "linear-gradient(120deg,#dcf3ef 0%,#a9dcd6 50%,#7cc4c1 100%)",
  rose: "linear-gradient(120deg,#ffe1ea 0%,#f6bfd2 50%,#e59ab6 100%)",
  fog: "linear-gradient(120deg,#f2f1ee 0%,#dedcd7 50%,#c6c3bc 100%)",
  aurora: "linear-gradient(120deg,#c2e9fb 0%,#a1c4fd 50%,#8fb8f6 100%)",
  lavender: "linear-gradient(120deg,#efe6ff 0%,#d9c8f5 50%,#c0a8e8 100%)",
  mint: "linear-gradient(120deg,#e4f7ef 0%,#bfe8d8 50%,#96d3bd 100%)",
  sunset: "linear-gradient(120deg,#ffd0a1 0%,#ff9d8a 45%,#f2739b 100%)",
  ocean: "linear-gradient(120deg,#d6f0f7 0%,#9ed3e8 50%,#69b3d6 100%)",
  forest: "linear-gradient(120deg,#dfe9d5 0%,#b6cda6 50%,#8baa7c 100%)",
  berry: "linear-gradient(120deg,#f7dce6 0%,#e8aec8 50%,#cf87ad 100%)",
  clay: "linear-gradient(120deg,#f3e3d3 0%,#dfc0a5 50%,#c49a7c 100%)",
  steel: "linear-gradient(120deg,#e6ebef 0%,#c5ced6 50%,#9faab5 100%)",
  butter: "linear-gradient(120deg,#fff4cf 0%,#ffe49a 50%,#f5cd68 100%)",
  blush: "linear-gradient(120deg,#ffeef2 0%,#ffd0dc 50%,#f5aec2 100%)",
  graphite: "linear-gradient(120deg,#3a3a3a 0%,#555 50%,#707070 100%)",
};

export function isImageCover(value: string | null): value is string {
  if (!value) return false;
  return !COVERS[value] && !value.startsWith("linear-gradient(");
}

export function coverStyle(value: string): CSSProperties {
  if (COVERS[value]) return { background: COVERS[value] };
  if (value.startsWith("linear-gradient(")) return { background: value };
  return {
    backgroundImage: `url("${value}")`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };
}
