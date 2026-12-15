// Render check stills at given seconds with one bundle: node stills.mjs out/dir 12.5 30 ...
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";
const [dir, ...secs] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Film", chromiumOptions: { gl: "angle-egl" } });
for (const s of secs) {
  const frame = Math.min(composition.durationInFrames - 1, Math.round(Number(s) * composition.fps));
  await renderStill({ serveUrl, composition, frame, output: path.join(dir, `t${String(s).padStart(6, "0")}.jpg`), imageFormat: "jpeg", jpegQuality: 85, chromiumOptions: { gl: "angle-egl" } });
  console.log("still", s);
}
