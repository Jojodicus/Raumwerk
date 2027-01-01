import { chromium, type Browser } from "@playwright/test";
import { existsSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import type { Look } from "../src/app/look.ts";
// Pictures of the home from an own hidden browser, so the open app stays as the
// user left it. The first one takes a few seconds, the next ones are quick.
const root = resolve(import.meta.dirname, "..");
let studio: Promise<{ server: ViteDevServer; browser: Browser }> | undefined,
  timer: NodeJS.Timeout | undefined;
async function open(folder: string, own: boolean) {
  process.env.RAUMWERK_LIVE = folder;
  const executablePath = ["/usr/bin/chromium", "/usr/sbin/chromium"].find((p) =>
    existsSync(p),
  );
  const browser = await chromium
    .launch({
      executablePath,
      args:
        process.platform === "linux"
          ? ["--use-angle=gl-egl", "--ignore-gpu-blocklist"]
          : [],
    })
    .catch((error: Error) => {
      throw Error(
        "No browser for pictures. Run pnpm exec playwright install chromium\n" +
          error.message.split("\n")[0],
      );
    });
  const server = await createServer({
    configFile: root + "/vite.config.ts",
    mode: own ? "private" : "development",
    // Standard output belongs to the protocol.
    logLevel: "silent",
    server: { port: 0, host: "127.0.0.1", hmr: false, ws: false },
  });
  await server.listen();
  return { server, browser };
}
export async function close() {
  clearTimeout(timer);
  const all = await studio?.catch(() => undefined);
  studio = undefined;
  await all?.browser.close();
  await all?.server.close();
}
export async function picture(folder: string, own: boolean, look: Look) {
  clearTimeout(timer);
  studio ??= open(folder, own);
  const { server, browser } = await studio.catch((error: Error) => {
    studio = undefined;
    throw error;
  });
  const { port } = server.httpServer!.address() as AddressInfo;
  // A fresh page has the model as it is now.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    await page.goto(
      `http://127.0.0.1:${port}/?look=${encodeURIComponent(JSON.stringify(look))}`,
    );
    await page
      .locator("body[data-looked], #problem")
      .waitFor({ state: "attached", timeout: 30000 });
    const problem =
      (await page.locator("body").getAttribute("data-problem")) ??
      ((await page.locator("#problem pre").count())
        ? await page.locator("#problem pre").textContent()
        : undefined);
    if (problem) throw Error(problem);
    return await page.screenshot({ type: "jpeg", quality: 82 });
  } finally {
    await context.close();
    timer = setTimeout(() => void close(), 5 * 60 * 1000);
    timer.unref();
  }
}
