// The product's own design system (.design/DESIGN.md): proof paper, warm ink, one red that only means held.
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

export const FPS = 30;
export const C = {
  paper: "#f4efe3", raised: "#fbf8f1", inset: "#e9e1cf", ink: "#1d1b16", quiet: "#5c5443", rule: "#1d1b1633",
  hold: "#b3141b", holdInk: "#8e0b07", release: "#064638", ask: "#8a5a00", askFill: "#bf9501",
  cy: "#059df3", mg: "#af1f66", yl: "#bf9501", mark: "#e7d7a6", lead: "#8d8a83", leadDark: "#55524c", wood: "#a9794a",
};
export const F = {
  serif: "'Instrument Serif', Georgia, serif",
  sans: "Archivo, 'Helvetica Neue', Arial, sans-serif",
  dots: "Doto, 'Courier New', monospace",
};
// Packet voice: Archivo 900 at width 62, caps.
export const PACKET: React.CSSProperties = { fontFamily: F.sans, fontWeight: 900, fontStretch: "62%", textTransform: "uppercase", letterSpacing: "0.01em" };

loadFont({ family: "Instrument Serif", url: staticFile("fonts/instrument-serif-latin-400-normal.woff2"), weight: "400" });
loadFont({ family: "Instrument Serif", url: staticFile("fonts/instrument-serif-latin-400-italic.woff2"), weight: "400", style: "italic" });
loadFont({ family: "Archivo", url: staticFile("fonts/archivo-latin-wdth-normal.woff2"), weight: "100 900", stretch: "62% 125%" } as Parameters<typeof loadFont>[0]);
loadFont({ family: "Doto", url: staticFile("fonts/doto-latin-wght-normal.woff2"), weight: "100 900" });
