import { expect, test, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
// The app, a second device and the assistant work on one file.
const folder = "test-results/live";
test.describe.configure({ mode: "serial" });
const home = async (...args: string[]) =>
  (
    await promisify(execFile)("pnpm", ["-s", "notes", ...args], {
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
  // Every step of its work shows, in the list and beside the closed one.
  await expect(p.locator("#assistant")).toContainText("Reading your notes");
  await home("progress", "Moving the table");
  await expect(p.locator("#assistant")).toContainText("Moving the table");
  await expect(p.locator("#working")).toBeHidden();
  await p.click("#closeJournal");
  await expect(p.locator("#working")).toContainText("Moving the table");
  // More notes reach it although it is busy.
  await p.click("#working");
  await p.click("#send");
  await expect(p.locator("#sendText")).toHaveText("Sent. It reads them next");
  expect(await home("measure", '{"room":"studio"}')).toContain("more notes");
  expect(await home("show")).not.toContain("sent more notes");
  // Its answer and its layout appear by themselves.
  const [{ id }] = (
    JSON.parse(await home("show")) as { notes: { id: string }[] }
  ).notes;
  await expect(home("answer", "1", "Moved")).rejects.toThrow("Use the ID");
  await home("answer", id, "Moved it 20 cm.");
  await expect(p.locator("#journal")).toContainText("Moved it 20 cm.");
  await expect(p.locator("#assistant b")).toHaveText("Finished");
  await expect(p.locator("#assistant")).toBeHidden({ timeout: 9000 });
  await expect(p.locator("#toastText")).toHaveText(
    "Your assistant answered a note",
  );
  writeFileSync(
    folder + "/changes.json",
    JSON.stringify({ move: { "studio/table": { x: 2.5, z: 2.2 } } }),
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
test("long steps can be read and answers cleared at once", async ({
  page: p,
}) => {
  await visit(p);
  const before = Number((await p.locator("#noteCount").textContent()) ?? 0);
  for (const [i, text] of ["Lower", "Wider", "Still open"].entries()) {
    await p.click("#pin");
    await p.mouse.click(450 + i * 60, 420);
    await p.keyboard.type(text);
    await p.click("#saveNote");
  }
  await expect
    .poll(async () => home("show"), { timeout: 8000 })
    .toContain("Still open");
  const step =
    "Comparing three places for the reading chair beside the window and the radiator";
  await home("progress", step);
  const whole = async (id: string) => {
    const words = p.locator(id + " b");
    await expect(words).toHaveText(step);
    await expect(words).toBeVisible();
    expect(await words.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(
      true,
    );
    await expect(p.locator(id)).toBeInViewport({ ratio: 1 });
  };
  const sizes = [
    [1100, 740],
    [390, 844],
    [844, 390],
  ];
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await whole("#working");
    await p.screenshot({ path: `test-results/working-${width}.png` });
  }
  await p.setViewportSize({ width: 390, height: 844 });
  const { notes } = JSON.parse(await home("show")) as {
    notes: { id: string; text: string; answer?: object }[];
  };
  for (const n of notes.filter((n) => /Lower|Wider/.test(n.text)))
    await home("answer", n.id, "Done. " + n.text);
  await home("progress", step);
  // On a phone the message with the way back stays below the step.
  await p.click("#notes");
  await p.click("#deleteAnswered");
  await p.click("#closeJournal");
  await whole("#working");
  await expect(p.locator("#toast")).toBeVisible();
  const box = async (id: string) => (await p.locator(id).boundingBox())!;
  await expect
    .poll(async () => {
      const step = await box("#working");
      return (await box("#toast")).y - step.y - step.height;
    })
    .toBeGreaterThan(0);
  await p.click("#toastAction");
  await p.setViewportSize({ width: 1100, height: 740 });
  await p.click("#notes");
  const answered = notes.filter((n) => n.answer).length + 2;
  await expect(p.locator("#answeredList li")).toHaveCount(answered);
  const open = before + 3 - answered;
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await whole("#assistant");
    await p.waitForTimeout(300);
    await p.screenshot({ path: `test-results/journal-${width}.png` });
  }
  await p.setViewportSize({ width: 1100, height: 740 });
  await p.click("#deleteAnswered");
  await expect(p.locator("#answeredGroup")).toBeHidden();
  await expect(p.locator("#openList li")).toHaveCount(open);
  await expect(p.locator("#toastText")).toHaveText(answered + " notes deleted");
  // One step back brings all of them back.
  await p.click("#toastAction");
  await expect(p.locator("#answeredList li")).toHaveCount(answered);
  // Sending the next notes ends the last round.
  await p.click("#send");
  await expect(p.locator("#answeredGroup")).toBeHidden();
  await expect(p.locator("#toastText")).toHaveText(answered + " notes deleted");
  const left = JSON.parse(await home("show")) as { notes: { text: string }[] };
  expect(left.notes).toHaveLength(open);
  await expect(p.locator("#noteCount")).toHaveText(String(open));
  await p.locator("#openList li button").first().click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: "test-results/card.png" });
});
test("a photo travels once, later edits stay small", async ({
  page: p,
  browser,
}) => {
  await visit(p);
  const sent: { url: string; size: number }[] = [];
  p.on("request", (r) => {
    if (r.method() === "PUT")
      sent.push({ url: r.url(), size: r.postDataBuffer()?.length ?? 0 });
  });
  await p.click("#pin");
  await p.mouse.click(550, 370);
  await p.keyboard.type("With a photo");
  await p.setInputFiles("#images", "docs/planner.png");
  await expect(p.locator("#previews img")).toHaveCount(1);
  await expect
    .poll(async () => home("show"), { timeout: 8000 })
    .toMatch(/photos\/[0-9a-f]{32}\.jpeg/);
  const uploads = () => sent.filter((r) => r.url.includes("/photos/"));
  expect(uploads()).toHaveLength(1);
  await p.keyboard.press("Escape");
  // Closing right after an edit still reaches the file.
  await p.click("#add");
  await p.locator("#kinds button", { hasText: "Armchair" }).click();
  await p.close();
  await expect
    .poll(async () => home("show"), { timeout: 8000 })
    .toContain('"kind": "armchair"');
  expect(uploads()).toHaveLength(1);
  for (const r of sent.filter((r) => !r.url.includes("/photos/")))
    expect(r.size).toBeLessThan(60000);
  // Another device shows the picture, and its backup stands on its own.
  const context = await browser.newContext(),
    phone = await context.newPage();
  await visit(phone);
  await phone.click("#notes");
  await phone.locator("#journal", { hasText: "With a photo" }).waitFor();
  await phone.locator("#journal button", { hasText: "With a photo" }).click();
  await expect(phone.locator("#previews img")).toHaveAttribute(
    "src",
    /^data:image\/jpeg/,
  );
  await context.close();
});
test("the assistant sees a layout without touching the open one", async ({
  page: p,
}) => {
  await visit(p);
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  const before = readFileSync(folder + "/live.json", "utf8");
  const file = (
    await home(
      "look",
      '{"view":"plan","room":"studio","piece":"studio/table","layout":"Wider path"}',
    )
  )
    .trim()
    .split("\n")
    .at(-1)!;
  // JPEG, 1280 pixels wide.
  const image = readFileSync(file);
  rmSync(file);
  expect(image.subarray(0, 2).toString("hex")).toBe("ffd8");
  expect(image.length).toBeGreaterThan(20000);
  await expect(home("look", '{"room":"attic"}')).rejects.toThrow(
    "No room attic",
  );
  expect(readFileSync(folder + "/live.json", "utf8")).toBe(before);
  await expect(p.locator("#layoutName")).toHaveText("Draft");
});
