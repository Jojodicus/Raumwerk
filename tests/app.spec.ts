import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body > canvas")).toHaveAttribute(
    "data-ready",
    "true",
    {
      timeout: 15000,
    },
  );
});
test("walk through opening and persist", async ({ page: p }) => {
  await p.screenshot({ path: "test-results/orbit.png" });
  await p.click("#walk");
  await expect(p.locator("#use")).toContainText("Open");
  await p.keyboard.press("e");
  await expect(p.locator("#use")).toBeHidden();
  await p.keyboard.down("w");
  await expect(p.locator("#where")).toHaveText("Bedroom", {
    timeout: 12000,
  });
  await p.keyboard.up("w");
  await p.reload();
  await p.click("#walk");
  await p.waitForTimeout(1400);
  await expect(p.locator("#use")).toBeHidden();
});
test("inspection, switch, editing and export", async ({ page: p }) => {
  await p.click("#info");
  await p.check("#collisions");
  await p.click("#plan");
  await p.click("#top");
  await p.screenshot({ path: "test-results/top.png" });
  await p.mouse.click(313, 370);
  await expect(p.locator("#heading")).toHaveText("Coffee table");
  await p.fill("#px", "2.3");
  await p.click("#apply");
  await expect(p.locator("#where")).toHaveText("Draft");
  await p.click("#undo");
  await expect(p.locator("#where")).toHaveText("Original");
  await p.click("#files");
  const download = p.waitForEvent("download");
  await p.click("#glb");
  const path = await (await download).path();
  const { readFileSync } = await import("node:fs");
  expect(readFileSync(path).subarray(0, 4).toString()).toBe("glTF");
  await p.setInputFiles("#scanFile", {
    name: "model.glb",
    mimeType: "model/gltf-binary",
    buffer: readFileSync(path),
  });
  await expect(p.locator("#scanStatus")).toContainText("Bounds", {
    timeout: 15000,
  });
  await p.click("dialog button");

  await p.click("#walk");
  await p.mouse.move(550, 370);
  await p.mouse.down();
  await p.mouse.move(435, 438);
  await p.mouse.up();
  await expect(p.locator("#use")).toContainText("Turn off light");
  await p.keyboard.press("e");
  await expect(p.locator("#use")).toContainText("Turn on light");
});
test("mobile", async ({ browser }) => {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await p.goto("/");
  await p.waitForSelector("canvas[data-ready]");
  await p.screenshot({ path: "test-results/mobile.png" });
  await p.tap("#walk");
  await expect(p.locator("#stick")).toBeVisible();
  await p.tap("#use");
  await expect(p.locator("#use")).toBeHidden();
  const cd = await p.context().newCDPSession(p);
  await cd.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 79, y: 718 }],
  });
  await expect(p.locator("#where")).toHaveText("Bedroom", {
    timeout: 12000,
  });
  await cd.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await p.close();
});

test("editable JSON restores the saved plan", async ({ page: p }) => {
  await p.click("#plan");
  await p.click("#top");
  await p.mouse.click(313, 370);
  await p.fill("#px", "2.3");
  await p.click("#apply");
  await p.click("#files");
  const download = p.waitForEvent("download");
  await p.click("#json");
  const path = await (await download).path();
  await p.click("#undo");
  await expect(p.locator("#where")).toHaveText("Original");
  const { readFileSync } = await import("node:fs");
  await p.setInputFiles("#file", {
    name: "plan.json",
    mimeType: "application/json",
    buffer: readFileSync(path),
  });
  await expect(p.locator("#where")).toHaveText("Draft");
  await p.mouse.click(348, 370);
  await expect(p.locator("#px")).toHaveValue("2.3");
});
test("drawer reverses from the walking view", async ({ page: p }) => {
  await p.click("#walk");
  await p.mouse.move(550, 370);
  await p.mouse.down();
  await p.mouse.move(265, 510);
  await p.mouse.up();
  await expect(p.locator("#use")).toContainText("Open drawer");
  await p.keyboard.press("e");
  await expect(p.locator("#use")).toContainText("Close drawer");
  await p.keyboard.press("e");
  await expect(p.locator("#use")).toContainText("Open drawer");
});
test("drag furniture and undo without leaving the plan", async ({
  page: p,
}) => {
  await p.click("#plan");
  await p.click("#top");
  await p.mouse.move(313, 370);
  await p.mouse.down();
  await p.mouse.move(370, 395, { steps: 5 });
  await p.mouse.up();
  await expect(p.locator("#where")).toHaveText("Draft");
  await expect(p.locator("#heading")).toHaveText("Coffee table");
  await p.keyboard.press("Escape");
  await expect(p.locator("#panel")).toBeHidden();
  await p.keyboard.press("Control+z");
  await expect(p.locator("#where")).toHaveText("Original");
});
test("pin, photo, measurement and private handoff", async ({ page: p }) => {
  await p.click("#top");
  await p.click("#notes");
  await p.click("#newNote");
  await p.mouse.click(313, 370);
  await p.fill("#comment", "Replace table");
  await p.setInputFiles("#images", {
    name: "idea.png",
    mimeType: "image/png",
    buffer: await p.screenshot(),
  });
  await expect(p.locator("#previews img")).toBeVisible();
  await p.click("#saveNote");
  await p.reload();
  await p.click("#top");
  await p.click("#pins button");
  await expect(p.locator("#comment")).toHaveValue("Replace table");
  await expect(p.locator("#previews img")).toBeVisible();
  await p.click("#close");
  await p.click("#measure");
  await p.mouse.click(448, 324);
  await p.mouse.click(448, 448);
  await p.fill("#field", "111");
  await p.click("#saveNote");
  await p.click("#notes");
  const dl = p.waitForEvent("download");
  await p.click("#handoff");
  const path = await (await dl).path();
  const { readFileSync } = await import("node:fs");
  const notes = JSON.parse(readFileSync(path, "utf8")).variants[0].notes;
  expect(notes[0].start.object).toBe("studio/table");
  expect(notes[0].photos[0]).toContain("data:image/png");
  expect(notes[1].fieldMeters).toBe(1.11);
  expect(notes[1].modelMeters).toBeCloseTo(1.105, 2);
});
test("room focus and layout survive view changes", async ({ page: p }) => {
  await p.selectOption("#room", "sleep");
  await p.click("#top");
  await p.click("#orbit");
  await expect(p.locator("#orbit")).toHaveClass(/active/);
  await p.click("#walk");
  await p.click("#plan");
  await expect(p.locator("#room")).toHaveValue("sleep");
  await expect(p.locator("#where")).toHaveText("Original");
});

test("measure across views, cancel and switch tools", async ({ page: p }) => {
  await p.click("#measure");
  await p.mouse.click(396, 370);
  await p.click("#top");
  await expect(p.locator("output")).toContainText("second");
  await p.mouse.move(448, 324);
  await expect(p.locator("output")).toContainText("cm");
  await p.click("#cancelTool");
  await expect(p.locator("output")).toBeHidden();
  await p.click("#measure");
  await p.click("#files");
  await expect(p.locator("output")).toBeHidden();
  await p.click("#walk");
  await expect(p.locator("#panel")).toBeHidden();
  await expect(p.locator("#layers")).toBeHidden();
});
test("note edits stay in their layout when navigating", async ({ page: p }) => {
  await p.click("#top");
  await p.click("#notes");
  await p.click("#newNote");
  await p.mouse.click(313, 370);
  await p.fill("#comment", "Keep this");
  await p.click("#orbit");
  await p.mouse.click(395, 370);
  await expect(p.locator("#comment")).toBeVisible();
  p.once("dialog", (d) => d.dismiss());
  await p.click("#walk");
  await expect(p.locator("#comment")).toHaveValue("Keep this");
  await p.click("#saveNote");
  await p.click("#inspect");
  await p.click("#top");
  await p.mouse.click(330, 370);
  await expect(p.locator("#edit")).toBeHidden();
});
test("locate overlapping notes and guard layout undo", async ({ page: p }) => {
  await p.click("#plan");
  await p.click("#top");
  await p.mouse.click(313, 370);
  await p.click("#apply");
  for (const note of ["Move", "Rotate"]) {
    await p.click("#notes");
    await p.click("#newNote");
    await p.mouse.click(313, 370);
    await expect(p.locator("#comment")).toBeFocused();
    await expect(p.locator("#anchor")).toContainText("Coffee table");
    await expect(p.locator("#pins .active")).toBeVisible();
    await p.keyboard.type(note);
    p.once("dialog", (d) => d.dismiss());
    await p.click("#undo");
    await expect(p.locator("#comment")).toHaveValue(note);
    await p.click("#saveNote");
  }
  const pins = p.locator("#pins button");
  await expect(pins).toHaveCount(2);
  const [a, b] = await pins.evaluateAll((ns) =>
    ns.map((n) => n.getBoundingClientRect()),
  );
  expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(34);
  await p.click("#notes");
  await p.locator("#entries button").last().click();
  await expect(p.locator("#comment")).toHaveValue("Rotate");
  await expect(p.locator("#pins .active")).toHaveText("2");
  await p.keyboard.press("Escape");
  await expect(p.locator("#notes")).toBeFocused();
});
test("Pin and measurement stay clear of the mobile editor", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click("#top");
  await p.click("#measure");
  await p.mouse.click(117, 422);
  await p.mouse.click(280, 422);
  await expect(p.locator("#saveNote")).toBeInViewport({ ratio: 1 });
  await expect(p.locator("#pins .active")).toBeVisible();
  const pin = await p.locator("#pins .active").boundingBox();
  const panel = await p.locator("#panel").boundingBox();
  expect(pin!.y + pin!.height + 38).toBeLessThan(panel!.y);
  await p.click("#saveNote");
  await p.click("#layers");
  await p.uncheck("#showPins");
  await expect(p.locator("#pins")).toBeHidden();
  await p.getByLabel("Architecture").uncheck();
  await p.click("#walk");
  await expect(p.locator("#use")).toContainText("Open");
});
test("a still scene is not redrawn", async ({ page: p }) => {
  await p.evaluate(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      document.body.dataset.draws = String(
        Number(document.body.dataset.draws ?? 0) + 1,
      );
      return draw.apply(this, args);
    };
  });
  const draws = () =>
    p.evaluate(() => Number(document.body.dataset.draws ?? 0));
  const during = async (ms: number) => {
    const before = await draws();
    await p.waitForTimeout(ms);
    return (await draws()) - before;
  };
  await p.click("#top");
  await expect.poll(draws).toBeGreaterThan(0);
  await expect.poll(() => during(400), { timeout: 15000 }).toBe(0);
  await p.click("#orbit");
  await expect.poll(() => during(100)).toBe(0);
  const before = await draws();
  await p.mouse.move(500, 400);
  await p.mouse.wheel(0, 200);
  await expect.poll(draws).toBeGreaterThan(before);
});
test("view is locked and edit previews are reversible", async ({ page: p }) => {
  await p.click("#top");
  await p.mouse.click(313, 370);
  await expect(p.locator("#edit")).toBeHidden();
  await expect(p.locator("#add")).toHaveCount(0);
  await p.click("#editMode");
  const width = await p.inputValue("#width");
  await p.click("#larger");
  await p.click("#smaller");
  await expect(p.locator("#width")).toHaveValue(width);
  await p.click("#smaller");
  await p.click("#larger");
  await expect(p.locator("#width")).toHaveValue(width);
  await p.locator("#turn").evaluate((el) => {
    (el as HTMLInputElement).value = "2";
    el.dispatchEvent(new Event("input"));
  });
  await expect(p.locator("#angle")).toHaveValue("0");
  await p.selectOption("#finish", "#526e65");
  await expect(p.locator("#where")).toHaveText("Original");
  await p.click("#cancelEdit");
  await expect(p.locator("#finish")).toHaveValue("");
  await p.fill("#width", "160");
  await p.click("#turnRight");
  await p.selectOption("#finish", "#526e65");
  await p.click("#apply");
  await p.screenshot({ path: "test-results/edit.png" });
  await expect(p.locator("#where")).toHaveText("Draft");
  await p.click("#plan");
  await expect(p.locator("#edit")).toBeHidden();
  await p.click("#editMode");
  await p.click("#restoreFinish");
  await expect(p.locator("#width")).toHaveValue("160");
  await expect(p.locator("#angle")).toHaveValue("90");
  await expect(p.locator("#finish")).toHaveValue("");
  await p.click("#remove");
  await expect(p.locator("#panel")).toBeHidden();
  await p.click("#undo");
  await p.reload();
  await p.click("#top");
  await p.mouse.click(313, 370);
  await expect(p.locator("#edit")).toBeHidden();
  await p.click("#editMode");
  await expect(p.locator("#width")).toHaveValue("160");
});
test("save and place another pin without opening the journal again", async ({
  page: p,
}) => {
  await p.click("#top");
  await p.click("#notes");
  await p.click("#newNote");
  await p.mouse.click(313, 370);
  await p.fill("#comment", "One");
  await expect(p.locator("#saveNext")).toBeVisible();
  await p.click("#saveNext");
  await p.mouse.click(410, 330);
  await expect(p.locator("#comment")).toHaveValue("");
  await p.fill("#comment", "Two");
  await p.click("#saveNote");
  await expect(p.locator("#entries button")).toHaveCount(2);
  await expect(p.locator("#newNote")).toBeVisible();
});
test("mobile view requires editing to be unlocked", async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click("#top");
  await p.mouse.click(117, 422);
  await expect(p.locator("#edit")).toBeHidden();
  await p.click("#editMode");
  await p.click("#larger");
  await p.click("#turnLeft");
  await expect(p.locator("#angle")).toHaveValue("-90");
  await p.click("#apply");
  await p.screenshot({ path: "test-results/mobile-edit.png" });
  await p.click("#plan");
  await expect(p.locator("#edit")).toBeHidden();
});
test("addressed pins leave the view, retain numbers and can reopen", async ({
  page: p,
}) => {
  await p.click("#top");
  await p.click("#notes");
  await p.click("#newNote");
  for (const [index, text] of ["first", "second"].entries()) {
    await p.mouse.click(313 + index * 100, 370);
    await p.fill("#comment", text);
    await p.click(index ? "#saveNote" : "#saveNext");
  }
  await p.locator("#entries button").first().click();
  await p.click("#resolve");
  await expect(p.locator("#pins button")).toHaveText("2");
  await p.reload();
  await p.click("#notes");
  await p.click("#archiveCount");
  await p.locator("#resolvedEntries button").click();
  await p.click("#resolve");
  await expect(p.locator("#entries button")).toHaveCount(2);
});
