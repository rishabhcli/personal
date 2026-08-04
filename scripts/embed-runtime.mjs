import { readFile } from "node:fs/promises";

const indexPath = new URL("../index.html", import.meta.url);
const html = await readFile(indexPath, "utf8");

const requiredAssets = ['href="/styles.css"', 'src="/main.js"'];
for (const asset of requiredAssets) {
  if (!html.includes(asset)) {
    throw new Error(`Missing static portfolio asset reference: ${asset}`);
  }
}

if (html.includes("runtime:start") || html.includes("command-center.mjs")) {
  throw new Error("The legacy embedded command-center runtime is still present in index.html");
}

console.log("Static portfolio runtime is linked and the legacy inline bundle is absent");
