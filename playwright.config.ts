import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const executablePath = process.env.CI
  ? undefined
  : ["/usr/bin/chromium", "/usr/sbin/chromium"].find((p) => existsSync(p));
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  workers: 1,
  // Lets CI shards split the tests of one file.
  fullyParallel: true,
  reporter: "list",
  // Hosted Chromium renders WebGL in software on a shared runner.
  timeout: process.env.CI ? 150000 : 60000,
  expect: { timeout: process.env.CI ? 20000 : 5000 },
  use: {
    baseURL: "http://localhost:5182",
    viewport: { width: 1100, height: 740 },
    launchOptions: { executablePath, args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: "pnpm build && pnpm preview --port 5182 --strictPort",
    url: "http://localhost:5182",
  },
});
