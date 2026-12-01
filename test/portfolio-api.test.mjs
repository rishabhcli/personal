import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { domains } = require("../data/portfolio-data");

let server;
let baseUrl;

function openPort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolve(address.port));
    });
  });
}

async function waitForServer() {
  const started = Date.now();
  while (Date.now() - started < 10_000) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // The child process is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Portfolio server did not become ready");
}

describe("public portfolio", () => {
  before(async () => {
    const port = await openPort();
    baseUrl = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ["server.js"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForServer();
  });

  after(() => server?.kill());

  it("serves the impact-led homepage without the legacy runtime", async () => {
    const response = await fetch(baseUrl);
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/html/);
    assert.match(html, /<h1[^>]*>[\s\S]*Rishabh[\s\S]*Bansal\./);
    assert.match(html, /mailto:hello@rishabhb\.dev/);
    assert.equal((html.match(/class="case case-/g) || []).length, 8);
    assert.ok(!html.includes("AnchorMesh"));
    assert.ok(!html.includes("command-center.mjs"));
    assert.ok(!html.includes("constellation-canvas"));
    assert.ok(!html.includes("runtime:start"));
    assert.ok(!html.includes("rishabh.rb@icloud.com"));
    assert.ok(!html.includes("rishabhb.me"));
    assert.ok(!html.includes("rishabhb.tech"));

    const csp = response.headers.get("content-security-policy");
    assert.match(csp, /font-src 'self'/);
    assert.ok(!csp.includes("fonts.googleapis.com"));
  });

  it("serves local project media and fonts with stable cache headers", async () => {
    const image = await fetch(`${baseUrl}/assets/portfolio/field-awareness.webp`);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/webp");
    assert.match(image.headers.get("cache-control"), /immutable/);
    assert.ok((await image.arrayBuffer()).byteLength > 10_000);

    const font = await fetch(`${baseUrl}/assets/fonts/bricolage-grotesque-700.ttf`);
    assert.equal(font.status, 200);
    assert.equal(font.headers.get("content-type"), "font/ttf");
  });

  it("keeps public profile data aligned with the homepage", async () => {
    const response = await fetch(`${baseUrl}/api/projects?detail=full`);
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.profile.email, "hello@rishabhb.dev");
    assert.equal(payload.profile.headline, "Incoming @ UIUC | 6x hackathon winner");
    assert.ok(domains.every((domain) => !domain.url.includes("rishabhb.me")));
    assert.ok(domains.every((domain) => !domain.url.includes("rishabhb.tech")));
    assert.ok(payload.projects.some((project) => project.slug === "anchormesh"));
  });

  it("rejects unlisted files", async () => {
    const response = await fetch(`${baseUrl}/package.json`);
    assert.equal(response.status, 404);

    const traversal = await fetch(`${baseUrl}/assets/fonts/%2e%2e%2f%2e%2e%2fpackage.json`);
    assert.equal(traversal.status, 404);
  });
});
