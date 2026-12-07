import { defineConfig } from "@playwright/test";

const pwa = process.env.BALL60_PWA === "1";
const basePath = process.env.BALL60_PWA_BASE_PATH ?? "/magic-ball";
const devOrigin = "http://127.0.0.1:3100";
const staticOrigin = "http://127.0.0.1:3101";

export default defineConfig({
  testDir: "./tests/e2e",
  expect: { timeout: 5000 },
  use: { trace: "retain-on-failure" },
  projects: pwa
    ? [{ name: "pwa", testMatch: "pwa.spec.ts", use: { baseURL: staticOrigin + basePath + "/" } }]
    : [{ name: "dev", testIgnore: "pwa.spec.ts", use: { baseURL: devOrigin } }],
  webServer: pwa ? {
    command: "pnpm build && node scripts/serve-export.mjs",
    url: staticOrigin + basePath + "/",
    env: { NEXT_PUBLIC_BASE_PATH: basePath },
    timeout: 90_000,
  } : {
    command: "pnpm dev --hostname 127.0.0.1 --port 3100",
    url: devOrigin,
    timeout: 60_000,
  },
});
