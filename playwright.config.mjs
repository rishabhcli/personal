import { defineConfig } from "@playwright/test";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const port = process.env.E2E_PORT || "4173";
const baseURL = `http://127.0.0.1:${port}`;
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH || cachedMacChromium();

function cachedMacChromium() {
  if (process.platform !== "darwin") return undefined;
  const cacheRoot = path.join(homedir(), "Library", "Caches", "ms-playwright");
  if (!existsSync(cacheRoot)) return undefined;

  const versions = readdirSync(cacheRoot)
    .filter((name) => name.startsWith("chromium_headless_shell-"))
    .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }));

  for (const version of versions) {
    for (const platform of ["mac-arm64", "mac-x64"]) {
      const executable = path.join(cacheRoot, version, `chrome-headless-shell-${platform}`, "chrome-headless-shell");
      if (existsSync(executable)) return executable;
    }
  }
  return undefined;
}

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL,
    launchOptions: chromiumPath ? { executablePath: chromiumPath } : undefined,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: "node server.js",
    url: baseURL,
    env: {
      ...process.env,
      PORT: port,
    },
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
