import { expect, test, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
// The app, a second device and the assistant work on one file.
const folder = "test-results/live";
const home = async (...args: string[]) =>
  (
    await promisify(execFile)("node", ["scripts/home.ts", ...args], {
      env: { ...process.env, RAUMWERK_LIVE: folder },
    })
  ).stdout;
async function visit(p: Page) {
  await p.goto("http://localhost:5183");
  await p.waitForSelector("canvas[data-ready]");
  await p.click("#top");
  await p.waitForTimeout(900);
}
test("notes and layouts travel without files", async ({ page: p, browser }) => {
  rmSync(folder, { recursive: true, force: true });
  await visit(p);
  // The user pins a note. Nothing is exported.
  await p.click("#pin");
  await p.mouse.click(550, 370);
  await p.keyboard.type("Too close to the wall");
  await p.keyboard.press("Escape");
  await expect
    .poll(async () => home("show").catch(() => ""), { timeout: 8000 })
    .toContain("Too close to the wall");
  // A waiting assistant hears the button.
  const waiting = home("wait");
  await p.waitForTimeout(1500);
  await p.click("#notes");
  await p.click("#send");
  await expect(p.locator("#sendText")).toHaveText("Your assistant is on it");
  expect(await waiting).toContain("Too close to the wall");
  // Its answer and its layout appear by themselves.
  await home("answer", "1", "Moved it 20 cm.");
  await expect(p.locator("#journal")).toContainText("Moved it 20 cm.");
  await expect(p.locator("#toastText")).toHaveText(
    "Your assistant answered a note",
  );
  writeFileSync(
    folder + "/changes.json",
    JSON.stringify({ edits: { "studio/table": { p: [2.5, 0, 2.2] } } }),
  );
  await home("layout", "Wider path", folder + "/changes.json");
  await expect(p.locator("#toastText")).toHaveText("New layout: Wider path");
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await p.click("#toastAction");
  await expect(p.locator("#layoutName")).toHaveText("Wider path");
  // A phone sees the same, looks elsewhere and undoes only its own changes.
  const context = await browser.newContext(),
    phone = await context.newPage();
  await visit(phone);
  await expect(phone.locator("#noteCount")).toHaveText("1");
  await phone.click("#layout");
  await expect(phone.locator("#layoutList")).toContainText("Wider path");
  await phone.keyboard.press("Escape");
  await phone.click("#pin");
  await phone.mouse.click(400, 400);
  await phone.keyboard.type("From the phone");
  await phone.keyboard.press("Escape");
  await expect(p.locator("#noteCount")).toHaveText("2", { timeout: 8000 });
  await expect(p.locator("#layoutName")).toHaveText("Wider path");
  await p.click("#undo");
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await expect(p.locator("#noteCount")).toHaveText("2");
  await context.close();
});
