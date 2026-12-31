import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const executablePath = ["/usr/bin/chromium", "/usr/sbin/chromium"].find((p) =>
  existsSync(p),
);
// Uses the GPU on Linux. SOFTWARE=1 tests the fallback without one.
const gpu = process.platform === "linux" && !process.env.SOFTWARE;
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  workers: gpu ? 8 : 2,
  fullyParallel: true,
  reporter: "list",
  timeout: 60000,
  use: {
    baseURL: "http://localhost:5182",
    actionTimeout: gpu ? 10000 : 0,
    viewport: { width: 1100, height: 740 },
    launchOptions: {
      executablePath,
      args: [
        "--enable-unsafe-swiftshader",
        ...(gpu ? ["--use-angle=gl-egl", "--ignore-gpu-blocklist"] : []),
      ],
    },
  },
  // The second server shares its layouts through a file.
  webServer: [
    {
      command: "pnpm build && pnpm preview --port 5182 --strictPort",
      url: "http://localhost:5182",
      env: { RAUMWERK_LIVE: "off" },
    },
    {
      command: "pnpm exec vite --port 5183 --strictPort --bypass-lock",
      url: "http://localhost:5183",
      env: { RAUMWERK_LIVE: "test-results/live" },
    },
  ],
});
