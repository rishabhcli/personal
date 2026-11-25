// Record trailer.html frame by frame, then encode:
//   node redesign/trailer/record.mjs 30 /tmp/frames
//   ffmpeg -framerate 30 -i /tmp/frames/%05d.jpg -c:v libx264 -pix_fmt yuv420p -crf 24 -preset slow -tune stillimage -movflags +faststart redesign/trailer/trailer.mp4
import { chromium } from "../../node_modules/playwright/index.mjs";
import fs from "node:fs";
const [, , fpsArg = "30", outDir] = process.argv;
const fps = Number(fpsArg);
fs.mkdirSync(outDir, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await p.goto(new URL("../trailer.html?capture", import.meta.url).href, { waitUntil: "networkidle" });
await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r)))); });
const total = Math.round((await p.evaluate(() => window.DURATION)) * fps);
const t0 = Date.now();
for (let i = 0; i < total; i++) {
  await p.evaluate((t) => window.render(t), i / fps);
  await p.screenshot({ path: `${outDir}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 94 });
  if (i % 300 === 0) console.log(`frame ${i}/${total} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
console.log(`done ${total} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
await b.close();
