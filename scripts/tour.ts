import { chromium } from "@playwright/test";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { promisify } from "node:util";
import { createServer } from "vite";
// Records docs/tour.avif from the demo. Each scene below can be changed alone.
const run = promisify(execFile),
  root = resolve(import.meta.dirname, ".."),
  work = mkdtempSync(join(tmpdir(), "raumwerk-tour-")),
  target = root + "/docs/tour.avif",
  [width, height] = [1280, 720];
const encoders = await run("ffmpeg", ["-hide_banner", "-encoders"]).catch(
  () => undefined,
);
if (!encoders?.stdout.includes("libsvtav1"))
  throw Error("Install ffmpeg with libsvtav1 first.");
process.env.RAUMWERK_LIVE = work + "/live";
const notes = (...args: string[]) =>
  run("node", ["scripts/notes.ts", ...args], { cwd: root });
// What the assistant answers with in the last scene.
writeFileSync(
  work + "/corner.json",
  JSON.stringify({
    add: [
      {
        room: "studio",
        kind: "armchair",
        x: 3.35,
        z: 3.3,
        turn: 215,
        color: "#4f7566",
      },
      { room: "studio", kind: "nightstand", x: 2.55, z: 3.72, turn: 180 },
      { room: "studio", kind: "plant", x: 4.3, z: 3.7 },
    ],
  }),
);
const server = await createServer({
  configFile: root + "/vite.config.ts",
  logLevel: "error",
  server: { port: 5190 },
});
await server.listen();
const linux = process.platform === "linux",
  browser = await chromium.launch({
    executablePath: ["/usr/bin/chromium", "/usr/sbin/chromium"].find((p) =>
      existsSync(p),
    ),
    args: linux ? ["--use-angle=gl-egl", "--ignore-gpu-blocklist"] : [],
  });
try {
  const page = await browser.newPage({ viewport: { width, height } });
  // A visible pointer and a caption, above everything else.
  await page.addInitScript({
    content: `
    localStorage.setItem("raumwerk-learned", '["move","walk"]');
    addEventListener("DOMContentLoaded", () => {
      const layer = (css) => {
        const node = document.createElement("div");
        node.popover = "manual";
        node.style.cssText = "position:fixed;margin:0;border:0;pointer-events:none;overflow:visible;" + css;
        document.body.append(node);
        return node;
      };
      const caption = layer("inset:84px auto auto 50%;translate:-50%;padding:11px 24px;border-radius:99px;background:#17704f;color:#fff;font:600 25px system-ui;opacity:0;transition:opacity .25s;box-shadow:0 6px 24px #0003");
      const pointer = layer("inset:0 auto auto 0;padding:0;background:none;filter:drop-shadow(0 2px 3px #0005)");
      pointer.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1-4 7z" fill="#17231d" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      document.getElementById("comment").spellcheck = false;
      addEventListener("pointermove", (e) => {
        pointer.style.transform = \`translate(\${e.clientX - 4}px, \${e.clientY - 2}px)\`;
      }, true);
      addEventListener("pointerdown", () => pointer.firstChild.animate([{ scale: 1 }, { scale: 0.75 }, { scale: 1 }], 220), true);
      // Menus that open later would cover them.
      window.lift = () => {
        for (const node of [caption, pointer]) {
          if (node.matches(":popover-open")) node.hidePopover();
          node.showPopover();
        }
      };
      window.say = (text) => {
        caption.style.opacity = 0;
        setTimeout(() => {
          caption.textContent = text;
          caption.style.opacity = 1;
        }, 180);
      };
      lift();
    });`,
  });
  // Walk starts in front of the door.
  await page.goto(server.resolvedUrls!.local[0] + "#view=start");
  await page.waitForSelector("canvas[data-ready]");
  await pause(2500);
  let [x, y] = [640, 560];
  await page.mouse.move(x, y);
  type Spot = [number, number];
  async function go([toX, toY]: Spot, ms = 400) {
    const [fromX, fromY] = [x, y],
      start = performance.now();
    for (let t = 0; t < 1;) {
      t = Math.min(1, (performance.now() - start) / ms);
      const k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      [x, y] = [fromX + (toX - fromX) * k, fromY + (toY - fromY) * k];
      await page.mouse.move(x, y);
      await pause(12);
    }
  }
  const caption = (text: string) =>
    page.evaluate(`say(${JSON.stringify(text)}); lift()`);
  async function click(at?: Spot) {
    if (at) await go(at);
    await page.mouse.down();
    await page.mouse.up();
    await page.evaluate("lift()");
  }
  async function drag(from: Spot, ...to: [Spot, number][]) {
    await go(from);
    await page.mouse.down();
    for (const [spot, ms] of to) await go(spot, ms);
    await pause(250);
    await page.mouse.up();
  }
  async function middle(selector: string): Promise<Spot> {
    const node = page.locator(selector).first();
    await node.waitFor({ timeout: 9000 });
    const box = (await node.boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2];
  }
  const press = async (selector: string) => click(await middle(selector));
  // Changes the view and fits the home into it.
  async function view(name: "top" | "orbit") {
    await press("#" + name);
    await page.keyboard.press("f");
    await pause(950);
  }
  // A point of the demo on the fitted plan, in metres.
  function plan(atX: number, atZ: number): Spot {
    const [top, bottom, side] = [76, 112, 48];
    const tall = Math.max(
        4.6 / (1 - (top + bottom) / height),
        8.96 / (width / height) / (1 - (2 * side) / width),
      ),
      scale = height / tall;
    return [
      width / 2 + (atX - 4.18) * scale,
      height / 2 + (atZ - 2) * scale + (top - bottom) / 2,
    ];
  }
  const client = await page.context().newCDPSession(page),
    times: number[] = [];
  client.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    writeFileSync(`${work}/${times.length}.jpg`, Buffer.from(data, "base64"));
    times.push(metadata.timestamp!);
    void client.send("Page.screencastFrameAck", { sessionId });
  });
  await client.send("Page.startScreencast", { format: "jpeg", quality: 95 });

  await caption("Your home in 3D");
  await drag(
    [700, 600],
    [[745, 592], 700],
    [[665, 592], 900],
    [[700, 592], 500],
  );

  await caption("Drag. Distances follow.");
  await view("top");
  await drag(plan(1.7, 2.3), [plan(1.85, 1.5), 1000]);
  await pause(700);

  await caption("Try any look");
  await view("orbit");
  // The sofa.
  await click([330, 345]);
  await pause(400);
  await press("#coloursButton");
  await go(await middle("#swatches button >> nth=2"));
  await pause(350);
  await press("#swatches button >> nth=4");
  await pause(450);

  // Walk looks at what is selected.
  await click([1130, 560]);
  await caption("Walk through it");
  await press("#walk");
  await pause(900);
  await press("#use");
  // The door swings open, then the way is free.
  await go([655, 585], 700);
  await pause(250);
  await click();
  await pause(1300);
  // Towards the window.
  await drag([560, 380], [[760, 385], 1300]);
  await pause(300);

  await caption("Ask your AI assistant for more");
  await view("top");
  const waiting = notes("wait");
  await press("#pin");
  await click(plan(3.3, 3.2));
  await pause(250);
  await page.keyboard.type("A cosy reading corner here", { delay: 42 });
  await pause(350);
  await page.keyboard.press("Escape");
  await press("#notes");
  await pause(350);
  await press("#send");
  await waiting;
  await notes("progress", "Trying a reading corner");
  await pause(1500);
  await notes("layout", "Reading corner", work + "/corner.json");
  await page
    .locator("#toastText", { hasText: "Reading corner" })
    .waitFor({ timeout: 9000 });
  await pause(300);
  await press("#toastAction");
  await pause(700);

  const { stdout } = await notes("show"),
    [{ id }] = (JSON.parse(stdout) as { notes: { id: string }[] }).notes;
  await notes("answer", id, "An armchair by the plant, with a side table.");
  await caption("Furnished by your assistant");
  await press("#notes");
  await view("orbit");
  await drag([700, 600], [[728, 606], 1500]);
  await pause(700);

  await client.send("Page.stopScreencast");
  writeFileSync(
    work + "/frames.txt",
    times
      .map(
        (t, i) =>
          `file '${i}.jpg'\nduration ${((times[i + 1] ?? t + 0.04) - t).toFixed(4)}`,
      )
      .join("\n"),
  );
  console.log("Encoding");
  await run("ffmpeg", [
    ...["-y", "-loglevel", "error", "-f", "concat", "-i", work + "/frames.txt"],
    ...["-vf", "fps=30", "-c:v", "libsvtav1", "-preset", "5", "-crf", "28"],
    ...["-pix_fmt", "yuv420p10le", "-g", "150", "-loop", "0", target],
  ]);
  console.log("Recorded docs/tour.avif");
} finally {
  await browser.close();
  await server.close();
  rmSync(work, { recursive: true, force: true });
}
