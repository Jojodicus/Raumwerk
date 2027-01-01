import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
const ready = (p: Page) =>
  expect(p.locator("body > canvas")).toHaveAttribute("data-ready", "true", {
    timeout: 15000,
  });
test.beforeEach(async ({ page }) => {
  // Native dialogs interrupt the work. None may appear.
  page.on("dialog", (d) => {
    throw Error("Unexpected dialog: " + d.message());
  });
  await page.goto("/");
  await ready(page);
});
// Waits until flights and fades are over.
const settled = async (p: Page) => {
  let before = "";
  await expect
    .poll(
      async () => {
        const now = (await p.screenshot()).toString("base64"),
          same = now === before;
        before = now;
        return same;
      },
      { intervals: [150], timeout: 15000 },
    )
    .toBe(true);
};
const show = async (p: Page, view: "top" | "orbit" | "walk") => {
  await p.click("#" + view);
  await expect(p.locator("#" + view)).toHaveAttribute("aria-pressed", "true");
  await p.waitForTimeout(750);
};
// Screen position of a point on the fitted plan of the demo.
function at(p: Page, x: number, z: number) {
  const { width: w, height: h } = p.viewportSize()!;
  const flat = h <= 520,
    small = w <= 760,
    side = small ? 14 : 48;
  const top = flat ? 64 : w < 1240 ? 120 : 76,
    bottom = flat ? 72 : 112;
  const tall = Math.max(
    4.6 / (1 - (top + bottom) / h),
    8.96 / (w / h) / (1 - (2 * side) / w),
  );
  const scale = h / tall;
  return {
    x: w / 2 + (x - 4.18) * scale,
    y: h / 2 + (z - 2) * scale + (top - bottom) / 2,
  };
}
const click = async (p: Page, x: number, z: number) => {
  const q = at(p, x, z);
  await p.mouse.click(q.x, q.y);
};
async function drag(p: Page, from: [number, number], to: [number, number]) {
  const a = at(p, ...from),
    b = at(p, ...to);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(b.x, b.y, { steps: 6 });
  await p.mouse.up();
}
// Beside the lamp, which hangs above the middle of the room.
const table: [number, number] = [1.7, 2.3];
const boxes = (p: Page) =>
  p.evaluate(() =>
    ["menu", "layout", "rooms", "undo", "notes", "top", "walk", "pin"].map(
      (id) => {
        const { x, y, width } = document
          .getElementById(id)!
          .getBoundingClientRect();
        return [id, x, y, width];
      },
    ),
  );

test("controls stay in place in every view, tool and selection", async ({
  page: p,
}) => {
  await p.screenshot({ path: "test-results/orbit.png" });
  const before = await boxes(p);
  await show(p, "top");
  expect(await boxes(p)).toEqual(before);
  await p.screenshot({ path: "test-results/top.png" });
  await click(p, ...table);
  await expect(p.locator("#name")).toHaveText("Coffee table");
  expect(await boxes(p)).toEqual(before);
  await p.screenshot({ path: "test-results/edit.png" });
  await p.click("#measure");
  expect(await boxes(p)).toEqual(before);
  await show(p, "walk");
  expect(await boxes(p)).toEqual(before);
});
test("selecting changes nothing in the scene but the contour", async ({
  page: p,
}) => {
  await show(p, "top");
  await p.mouse.move(5, 400);
  await settled(p);
  const lamp = at(p, 2.3, 2);
  const clip = { x: lamp.x - 6, y: lamp.y - 6, width: 12, height: 12 };
  const before = await p.screenshot({ clip });
  await click(p, 6.7, 2.8);
  await expect(p.locator("#name")).toHaveText("Bed");
  await p.mouse.move(5, 400);
  await settled(p);
  expect((await p.screenshot({ clip })).equals(before)).toBe(true);
});
test("dragging moves at once and can be undone, 3D asks for a selection", async ({
  page: p,
}) => {
  await show(p, "orbit");
  await p.mouse.move(550, 380);
  await p.mouse.down();
  await p.mouse.move(640, 380, { steps: 5 });
  await p.mouse.up();
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await show(p, "top");
  await p.click("#fit");
  await p.waitForTimeout(750);
  await click(p, ...table);
  await drag(p, table, [2.3, 2.5]);
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await expect(p.locator("#name")).toHaveText("Coffee table");
  await p.keyboard.press("Escape");
  await expect(p.locator("#bar")).toBeHidden();
  await p.keyboard.press("Control+z");
  await expect(p.locator("#layoutName")).toHaveText("Original");
});
test("furniture stops at walls and distances can be typed", async ({
  page: p,
}) => {
  await show(p, "top");
  await click(p, ...table);
  await drag(p, table, [1.7, 4.2]);
  const gaps = p.locator("#gaps button:visible");
  // Flush with the front wall: three distances remain.
  await expect(gaps).toHaveCount(3);
  await expect(p.locator("#clash")).toBeHidden();
  const right = p.locator("#gaps button").first();
  await right.click();
  await p.keyboard.type("50");
  await p.keyboard.press("Enter");
  await expect(right).toHaveText("50 cm");
  await p.keyboard.press("ArrowLeft");
  await expect(right).toHaveText("51 cm");
  await p.keyboard.press("Shift+ArrowLeft");
  await expect(right).toHaveText("61 cm");
  await p.keyboard.press("Control+z");
  await expect(right).toHaveText("50 cm");
});
test("a typed distance is kept on leaving and stays true after undo", async ({
  page: p,
}) => {
  await show(p, "top");
  await click(p, ...table);
  const right = p.locator("#gaps button").first(),
    before = "208 cm";
  await expect(right).toHaveText(before);
  await right.click();
  await p.keyboard.type("50");
  await p.mouse.click(5, 500);
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.click("#undo");
  // The piece is back with the next frame.
  await p.waitForTimeout(200);
  await click(p, ...table);
  await expect(right).toHaveText(before);
});
test("a piece belongs to the room it was moved to", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  await drag(p, table, [5.4, 3.3]);
  await expect(p.locator("#undo")).toBeEnabled();
  await p.click('#rooms [data-room="sleep"]');
  await expect(p.locator("#name")).toHaveText("Coffee table");
  await expect(p.locator("#bar")).toBeVisible();
  await show(p, "walk");
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("what is out of sight cannot be changed", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  await p.click("#show");
  await p.click('[data-show="empty"]');
  await p.keyboard.press("Escape");
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Delete");
  await expect(p.locator("#undo")).toBeDisabled();
});
test("a message goes away with the next change", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  await p.keyboard.press("Delete");
  await expect(p.locator("#toast")).toBeVisible();
  await click(p, 6.7, 2.8);
  await p.keyboard.press("ArrowUp");
  await expect(p.locator("#toast")).toBeHidden();
});
test("everything works from the keyboard", async ({ page: p }) => {
  await show(p, "top");
  await p.locator("body > canvas").focus();
  await p.keyboard.press("Enter");
  await expect(p.locator("#bar")).toBeVisible();
  const first = await p.locator("#name").innerText();
  await p.keyboard.press("Enter");
  await expect(p.locator("#name")).not.toHaveText(first);
  await p.keyboard.press("ArrowRight");
  await expect(p.locator("#undo")).toBeEnabled();
  await p.keyboard.press("Tab");
  expect(
    await p.evaluate(() => !!document.activeElement?.closest("#bar")),
  ).toBe(true);
});
test("walking resumes where you stood", async ({ page: p }) => {
  await show(p, "walk");
  await p.click('#rooms [data-room="sleep"]');
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const where = () => p.locator("#map .you").getAttribute("transform");
  await p.waitForTimeout(300);
  const before = await where();
  await show(p, "top");
  await expect(p.locator("#you")).toBeVisible();
  await show(p, "walk");
  const numbers = (s: string | null) =>
    s!.match(/[-\d.]+/g)!.map((n) => (+n).toFixed(2));
  expect(numbers(await where())).toEqual(numbers(before));
});
test("overlaps are named while moving", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  await drag(p, table, [0.8, 2.3]);
  await expect(p.locator("#clash")).toHaveText("Overlaps sofa");
  await p.click("#undo");
  await expect(p.locator("#clash")).toBeHidden();
});
test("rotate, colour and size apply directly and survive a reload", async ({
  page: p,
}) => {
  await show(p, "top");
  await click(p, ...table);
  await p.keyboard.press("r");
  await p.click("#sizesButton");
  await expect(p.locator("#angle")).toHaveValue("-90");
  await p.fill("#width", "140");
  await p.keyboard.press("Enter");
  await p.click("#coloursButton");
  await p.click('.swatch[title="Sage"]');
  await expect(p.locator('.swatch[title="Sage"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.reload();
  await ready(p);
  // The tab returns to the same view.
  await expect(p.locator("#top")).toHaveAttribute("aria-pressed", "true");
  await click(p, ...table);
  await p.click("#sizesButton");
  await expect(p.locator("#width")).toHaveValue("140");
  await expect(p.locator("#angle")).toHaveValue("-90");
  await p.click("#resetSize");
  await expect(p.locator("#width")).toHaveValue("107");
  // Invalid values leave the piece alone.
  await p.fill("#width", "0");
  await p.keyboard.press("Enter");
  await expect(p.locator("#width")).toHaveValue("107");
  await p.keyboard.press("Delete");
  await expect(p.locator("#bar")).toBeHidden();
  await p.click("#toastAction");
  await p.waitForTimeout(200);
  await click(p, ...table);
  await expect(p.locator("#name")).toHaveText("Coffee table");
});
test("layouts open where the button is, preview on hover and undo", async ({
  page: p,
}) => {
  await show(p, "top");
  await click(p, ...table);
  await drag(p, table, [2.6, 2.8]);
  await p.keyboard.press("Escape");
  const button = (await p.locator("#layout").boundingBox())!;
  await p.click("#layout");
  const list = p.locator("#layouts");
  await expect(list).toBeVisible();
  await p.waitForTimeout(200);
  const menu = (await list.boundingBox())!;
  expect(Math.abs(menu.x - button.x)).toBeLessThan(12);
  expect(menu.y - button.y - button.height).toBeLessThan(24);
  const rows = list.locator(".choice");
  await expect(rows.nth(1)).toHaveAttribute("aria-pressed", "true");
  const spot = at(p, 1.45, 2);
  const clip = { x: spot.x - 4, y: spot.y - 4, width: 8, height: 8 };
  await p.mouse.move(5, 500);
  await p.waitForTimeout(500);
  const draft = await p.screenshot({ clip });
  await rows.first().hover();
  await p.waitForTimeout(500);
  expect((await p.screenshot({ clip })).equals(draft)).toBe(false);
  // Looking is not choosing.
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.click("#fork");
  await p.keyboard.type("Movie night");
  await p.keyboard.press("Enter");
  await expect(p.locator("#layoutName")).toHaveText("Movie night");
  await p.getByRole("button", { name: "Delete Movie night" }).click();
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.click("#toastAction");
  await expect(p.locator("#layoutName")).toHaveText("Movie night");
});
test("walk starts with a view, turns by dragging and goes where you click", async ({
  page: p,
}) => {
  await p.click('[data-room="studio"]');
  await show(p, "walk");
  await expect(p.locator('[data-room="studio"][aria-pressed]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.waitForTimeout(300);
  const position = () => p.locator("#map .you").getAttribute("transform");
  const first = await position();
  await p.mouse.move(700, 300);
  await p.mouse.down();
  await p.mouse.move(500, 300, { steps: 4 });
  await p.mouse.up();
  await expect.poll(position).not.toBe(first);
  expect(await p.evaluate(() => document.pointerLockElement)).toBeNull();
  // Another room is one click away.
  await p.click('#rooms [data-room="sleep"]');
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await settled(p);
  // The floor right ahead.
  await p.mouse.move(550, 560);
  await p.mouse.down();
  await p.mouse.move(550, 300, { steps: 4 });
  await p.mouse.up();
  const before = await position();
  await p.mouse.click(800, 400);
  await expect.poll(position).not.toBe(before);
});
test("walk through the opened door with the keyboard", async ({ page: p }) => {
  // The recorded start faces the door.
  await p.goto("/#view=start");
  await p.reload();
  await ready(p);
  await show(p, "walk");
  await expect(p.locator("#use")).toContainText("Open door");
  await p.keyboard.press("e");
  await expect(p.locator("#use")).toBeHidden();
  await p.keyboard.down("w");
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 12000 },
  );
  await p.keyboard.up("w");
  await p.goto("/");
  await ready(p);
  await expect(p.locator("#walk")).toHaveAttribute("aria-pressed", "true");
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("double-clicking a floor walks there, placing notes does not", async ({
  page: p,
}) => {
  await show(p, "top");
  await p.click("#pin");
  const q = at(p, 3.4, 3.3);
  await p.mouse.dblclick(q.x, q.y);
  await expect(p.locator("#card")).toBeVisible();
  await expect(p.locator("#top")).toHaveAttribute("aria-pressed", "true");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(600);
  await p.mouse.dblclick(q.x, q.y);
  await expect(p.locator("#walk")).toHaveAttribute("aria-pressed", "true");
  await expect(p.locator('#rooms [data-room="studio"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("the walker can be dropped on the plan", async ({ page: p }) => {
  await show(p, "top");
  const from = (await p.locator("#walk").boundingBox())!,
    to = at(p, 5.4, 3.3);
  await p.mouse.move(from.x + 20, from.y + 20);
  await p.mouse.down();
  await p.mouse.move(to.x, to.y, { steps: 6 });
  await expect(p.locator("#pegman")).toBeVisible();
  await p.mouse.up();
  await expect(p.locator("#walk")).toHaveAttribute("aria-pressed", "true");
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(p.locator("#pegman")).toBeHidden();
});
test("notes save themselves and go into a backup", async ({ page: p }) => {
  await show(p, "top");
  await p.click("#pin");
  await click(p, ...table);
  await expect(p.locator("#comment")).toBeFocused();
  await p.keyboard.type("Replace table");
  await p.setInputFiles("#images", {
    name: "idea.png",
    mimeType: "image/png",
    buffer: await p.screenshot(),
  });
  await expect(p.locator("#previews img")).toBeVisible();
  // Leaving is enough.
  await p.keyboard.press("Escape");
  await expect(p.locator("#noteCount")).toHaveText("1");
  await p.click("#pin");
  await click(p, 6.7, 2.8);
  await p.keyboard.type("Closed by a reload");
  await p.reload();
  await ready(p);
  await expect(p.locator("#noteCount")).toHaveText("2");
  await p.locator("#pins button").first().click();
  await expect(p.locator("#comment")).toHaveValue("Replace table");
  await expect(p.locator("#previews img")).toBeVisible();
  await p.click("#closeCard");
  await p.click("#measure");
  await click(p, 3.2, 1.4);
  await click(p, 3.2, 2.5);
  await p.click("#keep");
  await p.fill("#field", "111");
  await p.click("#closeCard");
  await p.click("#notes");
  await expect(p.locator("#openList li")).toHaveCount(3);
  // This build has no assistant next to it.
  await expect(p.locator("#send")).toBeHidden();
  await p.click("#closeJournal");
  const download = p.waitForEvent("download");
  await p.click("#menu");
  await p.click("#backup");
  const path = await (await download).path();
  const { notes } = JSON.parse(readFileSync(path, "utf8"));
  expect(notes[0].start.object).toBe("studio/table");
  expect(notes[0].photos[0]).toContain("data:image/jpeg");
  expect(notes[2].fieldMeters).toBe(1.11);
  expect(notes[2].modelMeters).toBeCloseTo(1.1, 1);
});
test("notes keep their order, their undo step and every layout", async ({
  page: p,
}) => {
  await show(p, "top");
  await click(p, ...table);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Escape");
  for (const text of ["one", "two"]) {
    await p.click("#pin");
    await click(p, 3.4, 2.6);
    await p.keyboard.type(text);
    await p.click("#saveNote");
  }
  await p.locator("#pins button").first().click();
  await p.fill("#comment", "");
  await p.waitForTimeout(800);
  await p.fill("#comment", "one again");
  // Undo right after typing takes back the typing, not the table.
  await p.click("#undo");
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.click("#redo");
  await expect(p.locator("#comment")).toHaveValue("one again");
  await p.click("#layout");
  await p.locator("#layoutList .choice").first().click();
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await expect(p.locator("#noteCount")).toHaveText("2");
  await p.click("#notes");
  await expect(p.locator("#openList b")).toHaveText(["one again", "two"]);
});
test("notes can be finished, reopened, deleted and brought back", async ({
  page: p,
}) => {
  await show(p, "top");
  for (const text of ["First", "Second"]) {
    await p.keyboard.press("n");
    await click(p, 3.4, 2.6);
    await expect(p.locator("#comment")).toBeFocused();
    await p.keyboard.type(text);
    await p.keyboard.press("Control+Enter");
  }
  const pins = p.locator("#pins button");
  await expect(pins).toHaveCount(2);
  const [a, b] = await pins.evaluateAll((all) =>
    all.map((n) => n.getBoundingClientRect()),
  );
  expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(30);
  await p.click("#notes");
  await p.getByRole("button", { name: "Mark note 1 as done" }).click();
  await expect(pins).toHaveText(["2"]);
  await p.locator("#doneGroup summary").click();
  await p.locator("#doneList li button").first().click();
  await p.click("#resolve");
  await expect(p.locator("#openList li")).toHaveCount(2);
  await p.locator("#openList li button").first().click();
  await expect(p.locator("#comment")).toHaveValue("First");
  await p.click("#deleteNote");
  await expect(p.locator("#openList li")).toHaveCount(1);
  await p.click("#toastAction");
  await expect(p.locator("#openList li")).toHaveCount(2);
  // An empty note leaves no trace.
  await p.click("#closeJournal");
  await p.click("#pin");
  await click(p, 3.4, 2.6);
  await p.keyboard.press("Escape");
  await expect(p.locator("#noteCount")).toHaveText("2");
});
test("measure keeps its first point across views and Escape steps back", async ({
  page: p,
}) => {
  await show(p, "top");
  await p.keyboard.press("m");
  await click(p, 3.2, 1.4);
  const live = p.locator("#measured");
  await p.mouse.move(at(p, 3.2, 2).x, at(p, 3.2, 2).y);
  await expect(live).toBeVisible();
  await expect(p.locator("#keep")).toBeHidden();
  await click(p, 3.2, 2.5);
  await expect(p.locator("#distance")).toContainText("cm");
  await expect(p.locator("#keep")).toBeVisible();
  await click(p, 3.2, 1.4);
  await show(p, "orbit");
  await p.mouse.move(560, 420);
  await expect(live).toBeVisible();
  await expect(p.locator("#keep")).toBeHidden();
  await p.keyboard.press("Escape");
  await expect(p.locator("#measured")).toBeHidden();
  await expect(p.locator("#measure")).toHaveAttribute("aria-pressed", "false");
});
test("backup restores layouts, a wrong file changes nothing", async ({
  page: p,
}) => {
  await show(p, "top");
  await click(p, ...table);
  await p.keyboard.press("r");
  await p.click("#menu");
  const download = p.waitForEvent("download");
  await p.click("#backup");
  const path = await (await download).path();
  await p.click("#undo");
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await p.setInputFiles("#file", {
    name: "wrong.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(p.locator("#toastText")).toHaveText("Not a Raumwerk backup");
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await p.setInputFiles("#file", {
    name: "plan.json",
    mimeType: "application/json",
    buffer: readFileSync(path),
  });
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.click("#toastAction");
  await expect(p.locator("#layoutName")).toHaveText("Original");
});
test("the 3D export opens as a scan", async ({ page: p }) => {
  await p.click("#menu");
  const download = p.waitForEvent("download");
  await p.click("#glb");
  const buffer = readFileSync(await (await download).path());
  expect(buffer.subarray(0, 4).toString()).toBe("glTF");
  await p.setInputFiles("#scanFile", {
    name: "model.glb",
    mimeType: "model/gltf-binary",
    buffer,
  });
  await expect(p.locator("#scanStatus")).toContainText("about", {
    timeout: 15000,
  });
  await p.locator("#scanDialog button").click();
  await expect(p.locator("#scanDialog")).toBeHidden();
});
test("what is shown applies to every view", async ({ page: p }) => {
  await show(p, "top");
  await p.click("#show");
  await p.click('[data-show="empty"]');
  await p.keyboard.press("Escape");
  await click(p, ...table);
  await expect(p.locator("#bar")).toBeHidden();
  await p.click("#show");
  await p.click('[data-show="everything"]');
  await p.keyboard.press("Escape");
  // Nobody clicks what is not drawn yet.
  await settled(p);
  await click(p, ...table);
  await expect(p.locator("#name")).toHaveText("Coffee table");
});
test("phone: select, move and walk with one finger", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const p = await context.newPage();
  await p.goto("/");
  await ready(p);
  await p.screenshot({ path: "test-results/mobile.png" });
  await p.tap("#top");
  await p.waitForTimeout(750);
  const from = at(p, ...table);
  await p.touchscreen.tap(from.x, from.y);
  await expect(p.locator("#name")).toHaveText("Coffee table");
  await expect(p.locator("#remove")).toBeInViewport({ ratio: 1 });
  await p.screenshot({ path: "test-results/mobile-edit.png" });
  const cdp = await context.newCDPSession(p);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", dx = 0) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: from.x + dx, y: from.y }],
    });
  await touch("touchStart");
  for (const dx of [8, 16, 24, 32]) await touch("touchMove", dx);
  await touch("touchEnd");
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.tap("#walk");
  // The tools of a piece in view and the map never share the space.
  await expect(p.locator("#bar:visible, #map:visible")).toHaveCount(1);
  await p.tap('#rooms [data-room="sleep"]');
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (const id of ["menu", "layout", "undo", "notes", "top", "walk", "pin"])
    await expect(p.locator("#" + id)).toBeInViewport({ ratio: 1 });
  await context.close();
});
test("an unreadable photo is refused and costs nothing", async ({
  page: p,
}) => {
  await show(p, "top");
  await p.click("#pin");
  await click(p, ...table);
  await p.keyboard.type("Keep me");
  await p.setInputFiles("#images", {
    name: "empty.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(0),
  });
  await expect(p.locator("#toastText")).toHaveText("This photo cannot be read");
  await p.click("#saveNote");
  await p.reload();
  await ready(p);
  await expect(p.locator("#warning")).toBeHidden();
  await expect(p.locator("#noteCount")).toHaveText("1");
});
test("a chosen room follows a piece into the next one", async ({ page: p }) => {
  await show(p, "top");
  await p.click('#rooms [data-room="studio"]');
  await p.waitForTimeout(800);
  await p.mouse.click(5, 400);
  await p.click("#fit");
  await p.waitForTimeout(800);
  await p.locator("body > canvas").focus();
  while ((await p.locator("#name").innerText()) !== "Coffee table")
    await p.keyboard.press("Enter");
  // The pull is long enough to reach the next room at any zoom.
  await settled(p);
  const [right, left] = await Promise.all(
    [0, 2].map((n) => p.locator("#gaps button").nth(n).boundingBox()),
  );
  const x = (right!.x + left!.x + left!.width) / 2,
    y = right!.y + right!.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 480, y + 100, { steps: 8 });
  await p.mouse.up();
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(p.locator("#name")).toHaveText("Coffee table");
});
test("the wheel walks, but not through windows or sideways", async ({
  page: p,
}) => {
  await p.click('[data-room="studio"]');
  await show(p, "walk");
  const at = async () =>
    (await p.locator("#map .you").getAttribute("transform"))!
      .match(/[-\d.]+/g)!
      .slice(0, 2)
      .map(Number);
  await p.waitForTimeout(300);
  await p.mouse.move(550, 400);
  const start = await at();
  await p.mouse.wheel(300, 0);
  await p.waitForTimeout(300);
  const still = await at();
  expect(Math.hypot(still[0] - start[0], still[1] - start[1])).toBeLessThan(
    0.02,
  );
  await p.mouse.wheel(0, -100);
  await p.waitForTimeout(700);
  const step = await at();
  const length = Math.hypot(step[0] - start[0], step[1] - start[1]);
  expect(length).toBeGreaterThan(0.2);
  expect(length).toBeLessThan(0.8);
  for (let i = 0; i < 12; i++) {
    await p.mouse.wheel(0, -200);
    await p.waitForTimeout(120);
  }
  const [x, z] = await at();
  expect(x).toBeGreaterThan(-0.05);
  expect(z).toBeGreaterThan(-0.05);
  expect(z).toBeLessThan(4.05);
});
test("keys start tools, aim them and never end up in a note", async ({
  page: p,
}) => {
  await show(p, "top");
  await p.keyboard.press("Tab");
  await p.keyboard.press("m");
  await expect(p.locator("#aim")).toBeVisible();
  await p.keyboard.press("Enter");
  for (let i = 0; i < 4; i++) await p.keyboard.press("Shift+ArrowRight");
  await p.keyboard.press("Enter");
  await expect(p.locator("#keep")).toBeVisible();
  expect(parseFloat(await p.locator("#distance").innerText())).toBeGreaterThan(
    50,
  );
  await p.keyboard.press("Escape");
  await click(p, ...table);
  await p.keyboard.press("n");
  await expect(p.locator("#comment")).toBeFocused();
  await expect(p.locator("#comment")).toHaveValue("");
  await p.keyboard.press("Escape");
  await expect(p.locator("#noteCount")).toHaveText("");
  await expect(p.locator("body > canvas")).toBeFocused();
});
test("renaming by keyboard leaves the other layouts alone", async ({
  page: p,
}) => {
  await p.click("#layout");
  for (const name of ["B", "C", "D"]) {
    await p.click("#fork");
    await p.keyboard.type(name);
    await p.keyboard.press("Enter");
  }
  await p.getByRole("button", { name: "Rename D" }).click();
  await p.keyboard.type("Last");
  await p.keyboard.press("Tab");
  await expect(p.locator("#layoutList input")).toHaveCount(0);
  await expect(p.locator("#layoutList b")).toHaveText([
    "Original",
    "B",
    "C",
    "Last",
  ]);
});
test("a photo still arrives when its note is closed early", async ({
  page: p,
}) => {
  await show(p, "top");
  await p.click("#pin");
  await click(p, ...table);
  await p.keyboard.type("Look");
  const buffer = await p.screenshot();
  await p.setInputFiles("#images", [
    { name: "a.png", mimeType: "image/png", buffer },
    { name: "b.png", mimeType: "image/png", buffer },
  ]);
  await p.click("#saveNote");
  await p.waitForTimeout(1200);
  await p.click("#notes");
  await expect(p.locator("#journal")).toContainText("2 photos");
});
test("unreadable data is set aside while work goes on", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  await p.keyboard.press("ArrowRight");
  await p.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open("raumwerk", 1);
      open.onsuccess = () => done(open.result);
    });
    const store = () =>
      db.transaction("projects", "readwrite").objectStore("projects");
    const keys = await new Promise<IDBValidKey[]>((done) => {
      const all = store().getAllKeys();
      all.onsuccess = () => done(all.result);
    });
    for (const key of keys) store().put('{"broken":1}', key);
  });
  await p.reload();
  await ready(p);
  await expect(p.locator("#warning")).toBeVisible();
  await show(p, "top");
  await click(p, ...table);
  await p.keyboard.press("ArrowRight");
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.reload();
  await ready(p);
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  const saved = p.waitForEvent("download");
  await p.click("#warningAction");
  expect(readFileSync(await (await saved).path(), "utf8")).toBe('{"broken":1}');
  await expect(p.locator("#warning")).toBeHidden();
  await p.reload();
  await ready(p);
  await expect(p.locator("#warning")).toBeHidden();
});
test("two tabs keep each other's changes", async ({ page: p, context }) => {
  const other = await context.newPage();
  await other.goto(p.url());
  await ready(other);
  await show(p, "top");
  await p.click("#pin");
  await click(p, ...table);
  await p.fill("#comment", "From the first tab");
  await p.click("#closeCard");
  await expect(other.locator("#noteCount")).toHaveText("1");
  await show(other, "top");
  await click(other, ...table);
  await other.keyboard.press("ArrowRight");
  await expect(p.locator("#layout")).toBeVisible();
  await other.reload();
  await ready(other);
  await expect(other.locator("#noteCount")).toHaveText("1");
  await expect(other.locator("#layoutName")).toHaveText("Draft");
});
test("marks above the scene stay under the pointer while pressed", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1900, height: 1000 });
  await show(p, "top");
  const held = async (selector: string) => {
    const mark = p.locator(selector).first(),
      box = async () => (await mark.boundingBox())!;
    const a = await box();
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(250);
    const b = await box();
    expect(
      Math.hypot(
        a.x + a.width / 2 - b.x - b.width / 2,
        a.y + a.height / 2 - b.y - b.height / 2,
      ),
      selector,
    ).toBeLessThan(1);
    await p.mouse.up();
  };
  await held("#you");
  await show(p, "top");
  await p.click("#pin");
  await click(p, 6.7, 2.8);
  await p.fill("#comment", "Far from the corner");
  await p.click("#saveNote");
  for (const view of ["top", "orbit"] as const) {
    await show(p, view);
    await held("#pins button");
    await expect(p.locator("#card")).toBeVisible();
    await p.click("#closeCard");
  }
  await show(p, "top");
  await click(p, ...table);
  await expect(p.locator("#spin")).toBeVisible();
  await held("#gaps button:visible");
  await p.keyboard.press("Escape");
  await held("#spin");
});
test("saving a note never finishes it", async ({ page: p }) => {
  await show(p, "top");
  await p.click("#pin");
  await click(p, ...table);
  await expect(p.locator("#resolve")).toBeHidden();
  await p.fill("#comment", "Too large");
  // Saved while typing. The buttons stay as they were.
  await expect(p.locator("#noteCount")).toHaveText("1");
  await expect(p.locator("#saveNote")).toHaveText("Save");
  await expect(p.locator("#resolve")).toBeHidden();
  await p.click("#saveNote");
  await expect(p.locator("#card")).toBeHidden();
  await p.locator("#pins button").click();
  await expect(p.locator("#resolve")).toHaveText("Mark as done");
  await p.fill("#comment", "Much too large");
  await p.click("#saveNote");
  await expect(p.locator("#noteCount")).toHaveText("1");
  await p.locator("#pins button").click();
  await p.click("#resolve");
  await expect(p.locator("#noteCount")).toHaveText("");
});
test("undoing Done keeps the note", async ({ page: p }) => {
  await show(p, "top");
  await p.click("#pin");
  await click(p, ...table);
  await p.fill("#comment", "Too large");
  await p.waitForTimeout(700);
  await p.fill("#comment", "Too large here");
  await p.click("#saveNote");
  await p.locator("#pins button").click();
  await p.click("#resolve");
  await p.click("#toastAction");
  await expect(p.locator("#noteCount")).toHaveText("1");
});
test("Escape and Delete end a drag cleanly", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  const q = at(p, ...table);
  await p.mouse.move(q.x, q.y);
  await p.mouse.down();
  await p.mouse.move(q.x + 40, q.y, { steps: 4 });
  await p.keyboard.press("Delete");
  await p.keyboard.press("Escape");
  await p.mouse.move(q.x + 80, q.y, { steps: 4 });
  await p.mouse.up();
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await expect(p.locator("#undo")).toBeDisabled();
});
test("pieces are added, duplicated and put back", async ({ page: p }) => {
  await show(p, "top");
  await p.click("#add");
  await expect(p.locator("#kinds img")).toHaveCount(
    (await p.locator("#kinds button").count()) - 1,
  );
  await p.locator("#kinds button", { hasText: /^Chair$/ }).click();
  await expect(p.locator("#name")).toHaveText("Chair");
  await expect(p.locator("#clash")).toBeHidden();
  await p.keyboard.press("Control+d");
  await p.keyboard.press("Delete");
  await p.click("#undo");
  await p.click("#undo");
  await p.click("#undo");
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await click(p, ...table);
  await p.keyboard.press("Delete");
  await p.click("#add");
  await p.locator("#removed button").click();
  await expect(p.locator("#name")).toHaveText(/table/i);
});
test("a mouse drags a highlighted piece at once on the plan", async ({
  page: p,
}) => {
  await show(p, "top");
  const q = at(p, ...table);
  await p.mouse.move(q.x, q.y);
  await p.mouse.down();
  await p.mouse.move(q.x + 60, q.y, { steps: 5 });
  await p.mouse.up();
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await expect(p.locator("#name")).toHaveText(/table/i);
});
test("choosing a room compiles nothing", async ({ page: p }) => {
  await p.evaluate(() => {
    const gl = WebGL2RenderingContext.prototype,
      link = gl.linkProgram;
    gl.linkProgram = function (program) {
      document.body.dataset.compiled = "yes";
      link.call(this, program);
    };
  });
  await show(p, "orbit");
  await p.click('#rooms [data-room="sleep"]');
  await p.waitForTimeout(1200);
  expect(await p.evaluate(() => document.body.dataset.compiled)).toBe(
    undefined,
  );
});
test("tool buttons work from the keyboard", async ({ page: p }) => {
  await show(p, "top");
  await p.keyboard.press("Tab");
  await p.locator("#measure").focus();
  await p.keyboard.press("Enter");
  await expect(p.locator("#aim")).toBeVisible();
  await p.keyboard.press("Enter");
  await p.keyboard.press("Shift+ArrowRight");
  await p.keyboard.press("Enter");
  await expect(p.locator("#keep")).toBeVisible();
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
  await expect.poll(() => during(400), { timeout: 15000 }).toBe(0);
  const before = await draws();
  await p.mouse.move(500, 400);
  await p.mouse.wheel(0, 200);
  await expect.poll(draws).toBeGreaterThan(before);
});
test("mistakes are named where they happen", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  // More than the room has.
  const right = p.locator("#gaps button").first();
  await right.click();
  await p.keyboard.type("900");
  await p.keyboard.press("Enter");
  await expect(p.locator("#toastText")).toContainText("At most");
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await drag(p, table, [4, 2.3]);
  await expect(p.locator("#clash")).toHaveText("Blocks the door");
  await p.click("#undo");
  await expect(p.locator("#clash")).toBeHidden();
  // Undoing leads back to the layout the change was made in.
  await expect(p.locator("#layoutName")).toHaveText("Original");
});
test("a piece fills a gap", async ({ page: p }) => {
  await show(p, "top");
  // It stands between the plant and the corner.
  await click(p, 3.6, 0.3);
  await expect(p.locator("#name")).toHaveText("Sideboard");
  await p.click("#sizesButton");
  await expect(p.locator("#gapFill")).toBeHidden();
  const wide = 280;
  await p.fill("#width", String(wide));
  await p.press("#width", "Enter");
  await expect(p.locator("#gapFill")).toBeVisible();
  await p.click("#gapFill");
  await expect
    .poll(async () => +(await p.inputValue("#width")))
    .toBeGreaterThan(wide + 5);
  await expect(p.locator("#clash")).not.toContainText("plant");
  await expect(p.locator("#gapFill")).toBeHidden();
});
for (const [name, viewport] of [
  ["upright", { width: 390, height: 844 }],
  ["on its side", { width: 844, height: 390 }],
] as const)
  test(`phone ${name}: panels never cover their piece`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport,
      hasTouch: true,
      isMobile: true,
    });
    const p = await context.newPage();
    await p.goto("/");
    await ready(p);
    await p.tap("#top");
    await p.waitForTimeout(750);
    // The bed lies at the far right.
    const from = at(p, 6.9, 2.7);
    await p.touchscreen.tap(from.x, from.y);
    await expect(p.locator("#name")).toHaveText("Bed");
    for (const open of ["", "#sizesButton"]) {
      if (open) await p.tap(open);
      await p.waitForTimeout(800);
      const bar = (await p.locator("#bar").boundingBox())!,
        spin = (await p.locator("#spin").boundingBox())!;
      // The handle sits at a corner of the piece.
      if (viewport.width > viewport.height)
        expect(spin.x + spin.width / 2).toBeLessThan(bar.x + 30);
      else expect(spin.y + spin.height / 2).toBeLessThan(bar.y + 30);
      await p.screenshot({
        path: `test-results/phone-${viewport.width}${open.slice(1)}.png`,
      });
    }
    await context.close();
  });
test("checks for people who model stay out of the way", async ({ page: p }) => {
  await p.click("#show");
  await expect(p.locator("#height")).toBeVisible();
  await expect(p.locator("#quality")).toBeVisible();
  await expect(p.locator("#developer")).toBeHidden();
  await p.goto("/?dev");
  await ready(p);
  await p.click("#show");
  await expect(p.locator("#performance")).toBeVisible();
});
test("phone: distances never cover each other", async ({ browser }) => {
  const p = await (
    await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage();
  await p.goto("http://localhost:5182");
  await ready(p);
  // Shadows are off on phones, so nothing offers them.
  await p.click("#show");
  await expect(p.locator("#height")).toBeVisible();
  await expect(p.locator("#quality")).toBeHidden();
  await p.keyboard.press("Escape");
  for (const view of ["top", "orbit"] as const) {
    await show(p, view);
    for (let i = 0; i < 4; i++) {
      await p.locator("body > canvas").press("Enter");
      await p.waitForTimeout(700);
      const boxes = await p.evaluate(() =>
        [...document.querySelectorAll("#gaps > button:not([hidden])")].map(
          (b) => b.getBoundingClientRect().toJSON() as DOMRect,
        ),
      );
      expect(boxes.length).toBeGreaterThan(0);
      for (const [n, a] of boxes.entries())
        for (const b of boxes.slice(n + 1))
          expect(
            a.right <= b.left ||
              b.right <= a.left ||
              a.bottom <= b.top ||
              b.bottom <= a.top,
          ).toBe(true);
    }
  }
});
test("a failed read never costs the saved layouts", async ({ page: p }) => {
  await show(p, "top");
  await drag(p, table, [2.6, 1.6]);
  await expect(p.locator("#layoutName")).toHaveText("Draft");
  await p.waitForTimeout(300);
  await p.addInitScript(() => {
    const { get } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.get = function (key) {
      const got = get.call(this, key);
      if (sessionStorage.getItem("broken")) this.transaction.abort();
      return got;
    };
  });
  await p.evaluate(() => sessionStorage.setItem("broken", "1"));
  await p.reload();
  await ready(p);
  await expect(p.locator("#warningText")).toHaveText("Changes are not saved");
  await expect(p.locator("#layoutName")).toHaveText("Original");
  await drag(p, table, [2.2, 1.6]);
  await p.evaluate(() => sessionStorage.removeItem("broken"));
  await p.reload();
  await ready(p);
  await expect(p.locator("#warning")).toBeHidden();
  await expect(p.locator("#layoutName")).toHaveText("Draft");
});
test("two tabs that change things at once keep both", async ({
  page: p,
  context,
}) => {
  const other = await context.newPage();
  await other.goto("/");
  await ready(other);
  await show(other, "top");
  await p.bringToFront();
  await p.click("#pin");
  await p.mouse.click(550, 370);
  // The note is saved a moment later. The table moves before that.
  await p.keyboard.type("Both stay");
  await other.evaluate(() => 0);
  await drag(other, table, [2.6, 1.6]);
  await p.keyboard.press("Escape");
  for (const page of [p, other]) {
    await expect(page.locator("#noteCount")).toHaveText("1");
    await page.click("#layout");
    await expect(page.locator("#layoutList")).toContainText("Draft");
    await page.keyboard.press("Escape");
  }
  await p.waitForTimeout(300);
  await p.reload();
  await ready(p);
  await expect(p.locator("#noteCount")).toHaveText("1");
  await p.click("#layout");
  await expect(p.locator("#layoutList")).toContainText("Draft");
});
test("what the catalog lacks becomes a note", async ({ page: p }) => {
  await show(p, "top");
  await p.click("#add");
  const kinds = p.locator("#kinds");
  expect(
    await kinds.evaluate((n) => n.scrollHeight - n.clientHeight),
  ).toBeLessThanOrEqual(1);
  await p.click("#other");
  await click(p, 3.2, 3.2);
  await expect(p.locator("#comment")).toBeFocused();
});
test("walking steps on rugs instead of choosing them", async ({ page: p }) => {
  await show(p, "walk");
  await p.waitForTimeout(500);
  const you = p.locator("#map .you"),
    before = await you.getAttribute("transform");
  await p.mouse.click(450, 610);
  await expect(you).not.toHaveAttribute("transform", before!);
  await expect(p.locator("#bar")).toBeHidden();
});
const where = async (p: Page) => {
  const [x, z, turn] = (await p.locator("#map .you").getAttribute("transform"))!
    .match(/-?[\d.]+(e-\d+)?/g)!
    .map(Number);
  return { x, z, turn };
};
const facingDoor = async (p: Page) => {
  await p.goto("/#view=start");
  await p.reload();
  await ready(p);
  await show(p, "walk");
  await expect(p.locator("#use")).toContainText("Open door");
};
test("doors and lights are no undo step and stay as they are", async ({
  page: p,
}) => {
  await show(p, "top");
  await drag(p, table, [1.9, 1.5]);
  await expect(p.locator("#undo")).toBeEnabled();
  await p.keyboard.press("Escape");
  await p.click("#undo");
  await expect(p.locator("#redo")).toBeEnabled();
  await p.click("#redo");
  await facingDoor(p);
  await expect(p.locator("#undo")).toBeDisabled();
  await p.keyboard.press("e");
  await expect(p.locator("#use")).toBeHidden();
  await expect(p.locator("#undo")).toBeDisabled();
  // Undoing a first change returns to Original with the door still open.
  await show(p, "top");
  await drag(p, [1.9, 1.5], [1.7, 2.3]);
  await expect(p.locator("#undo")).toBeEnabled();
  await p.click("#undo");
  await show(p, "walk");
  await expect(p.locator("#use")).toBeHidden();
  await expect(p.locator("#redo")).toBeEnabled();
});
test("mouse look turns without a button, Esc frees it and V goes back", async ({
  page: p,
}) => {
  await facingDoor(p);
  const held = () => p.evaluate(() => !!document.pointerLockElement);
  await p.mouse.move(550, 300);
  await p.click("#gaze");
  await expect.poll(held).toBe(true);
  await expect(p.locator("#sight")).toBeVisible();
  // The browser counts from where the button was clicked.
  await p.mouse.move(550, 300);
  await p.waitForTimeout(200);
  const before = await where(p);
  await p.mouse.move(700, 250, { steps: 3 });
  // To the right, as in games.
  await expect.poll(async () => (await where(p)).turn).not.toBe(before.turn);
  const after = await where(p);
  expect(after.turn).toBeGreaterThan(before.turn);
  await p.screenshot({ path: "test-results/mouselook.png" });
  await p.keyboard.press("Escape");
  await expect.poll(held).toBe(false);
  await expect(p.locator("#hint")).toHaveText("Click to look around");
  await p.screenshot({ path: "test-results/mouselook-free.png" });
  // A click on the floor takes the mouse back and does not walk.
  await p.waitForTimeout(1500);
  const stood = await where(p);
  await p.mouse.click(550, 600);
  await expect.poll(held).toBe(true);
  await p.waitForTimeout(400);
  expect((await where(p)).x).toBeCloseTo(stood.x, 2);
  await p.keyboard.press("v");
  await expect.poll(held).toBe(false);
  await expect(p.locator("#gaze")).toHaveAttribute("aria-pressed", "false");
});
test("Shift sprints, Ctrl crouches and a tap stays down", async ({
  page: p,
}) => {
  await facingDoor(p);
  await p.keyboard.press("e");
  await p.waitForTimeout(1200);
  const run = async (...keys: string[]) => {
    const a = await where(p);
    for (const key of keys) await p.keyboard.down(key);
    await p.waitForTimeout(500);
    for (const key of keys.reverse()) await p.keyboard.up(key);
    await p.waitForTimeout(100);
    const b = await where(p);
    return Math.hypot(a.x - b.x, a.z - b.z);
  };
  const low = await run("Control", "w"),
    plain = await run("w"),
    fast = await run("Shift", "s");
  expect(low).toBeGreaterThan(0.2);
  expect(plain).toBeGreaterThan(low * 1.4);
  expect(fast).toBeGreaterThan(plain * 1.3);
  await p.keyboard.press("Control");
  await p.waitForTimeout(400);
  await p.screenshot({ path: "test-results/crouch.png" });
  expect(await run("w")).toBeLessThan(plain * 0.75);
  await p.keyboard.press("Control");
  await p.waitForTimeout(400);
  expect(await run("w")).toBeGreaterThan(low * 1.4);
});
test("clicking away or again only lets go", async ({ page: p }) => {
  await show(p, "top");
  await click(p, ...table);
  await expect(p.locator("#bar")).toBeVisible();
  // The rug lies below. After the last piece nothing is selected.
  await p.waitForTimeout(600);
  await click(p, ...table);
  await expect(p.locator("#name")).not.toHaveText("Coffee table");
  await p.waitForTimeout(600);
  await click(p, ...table);
  await expect(p.locator("#bar")).toBeHidden();
  await show(p, "walk");
  await p.waitForTimeout(300);
  await p.locator("canvas").first().focus();
  await p.keyboard.press("Enter");
  await expect(p.locator("#bar")).toBeVisible();
  // The tools take their place with the next frame.
  await p.waitForTimeout(300);
  const before = await where(p);
  await p.mouse.click(450, 610);
  await expect(p.locator("#bar")).toBeHidden();
  await p.waitForTimeout(600);
  expect(await where(p)).toEqual(before);
  // The next click walks again.
  await p.mouse.click(450, 610);
  await expect.poll(() => where(p)).not.toEqual(before);
});
test("the room mark slides through a doorway", async ({ page: p }) => {
  await facingDoor(p);
  await p.evaluate(() => {
    const seen = ((window as unknown as { seen: string[] }).seen =
      []) as string[];
    const rooms = document.getElementById("rooms")!;
    new MutationObserver(() => {
      if (!rooms.querySelector('[aria-pressed="true"]')) seen.push("none");
      requestAnimationFrame(() => {
        if (
          rooms
            .getAnimations({ subtree: true })
            .some((a) => !(a instanceof CSSTransition))
        )
          seen.push("slides");
      });
    }).observe(rooms, { subtree: true, attributeFilter: ["aria-pressed"] });
  });
  await p.keyboard.press("e");
  await p.keyboard.down("w");
  await expect(p.locator('#rooms [data-room="sleep"]')).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 12000 },
  );
  await p.keyboard.up("w");
  const seen = () =>
    p.evaluate(() => (window as unknown as { seen: string[] }).seen);
  await expect.poll(seen).toContain("slides");
  expect(await seen()).not.toContain("none");
});
test("products show their price, their shop and what a room costs", async ({
  page: p,
}) => {
  await show(p, "top");
  await p.click("#costsButton");
  const rooms = p.locator("#costRooms section");
  await expect(rooms.locator("h2")).toHaveText([
    "Living room€1,438.50",
    "Bedroom€899",
  ]);
  await expect(p.locator("#costTotal")).toHaveText("All rooms€2,337.50");
  await expect(rooms.first()).toContainText("pieces have no price");
  await expect(p.locator("#costNote")).toHaveText("Prices from 31 Dec 2026");
  await p.screenshot({ path: "test-results/costs.png" });
  const sofa = rooms.getByRole("link", { name: "Sofa" });
  await expect(sofa).toHaveAttribute("href", "https://example.com/sofa");
  await expect(sofa).toHaveAttribute("target", "_blank");
  // What has no link copies its name.
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const copied = () => p.evaluate(() => navigator.clipboard.readText());
  await rooms.getByRole("button", { name: "Coffee table" }).click();
  await expect(p.locator("#toastText")).toHaveText("Coffee table copied");
  await expect(rooms.first()).toContainText("Coffee table");
  // Nothing covers the message, and an Escape still reaches the menu.
  expect(
    await p.locator("#toastText").evaluate((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2) === node;
    }),
  ).toBe(true);
  expect(await copied()).toBe("Coffee table");
  await p.keyboard.press("Escape");
  await expect(p.locator("#costs")).toBeHidden();
  // The selection does the same.
  await click(p, 0.63, 1.5);
  await expect(p.locator("#name a")).toHaveAttribute(
    "href",
    "https://example.com/sofa",
  );
  await expect(p.locator("#price")).toHaveText("€1,249");
  await p.screenshot({ path: "test-results/product.png" });
  await p.evaluate(() => navigator.clipboard.writeText(""));
  await click(p, ...table);
  await expect(p.locator("#price")).toHaveText("€189.50");
  await p.click("#name button");
  await expect.poll(copied).toBe("Coffee table");
  // Copies cost the same again, removed pieces nothing.
  await p.keyboard.press("Control+d");
  await p.click("#costsButton");
  await expect(rooms.first()).toContainText("2 × €189.50");
  await p.keyboard.press("Control+z");
  await expect(p.locator("#costTotal")).toHaveText("All rooms€2,337.50");
  await p.keyboard.press("Escape");
  await click(p, ...table);
  await expect(p.locator("#price")).toHaveText("€189.50");
  await p.keyboard.press("Delete");
  await p.click("#costsButton");
  await expect(p.locator("#costTotal")).toHaveText("All rooms€2,148");
});
test("phone: the cost list fits", async ({ browser }) => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
    });
    const p = await context.newPage();
    await p.goto("/");
    await ready(p);
    for (const id of ["menu", "layout", "undo", "costsButton", "notes"])
      await expect(p.locator("#" + id)).toBeInViewport({ ratio: 1 });
    await p.tap("#costsButton");
    await expect(p.locator("#costs")).toBeInViewport({ ratio: 1 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `test-results/costs-${width}.png` });
    await p.locator("#costRooms button").tap();
    await expect(p.locator("#toast")).toBeVisible();
    const [message, menu] = await Promise.all(
      ["#toast", "#costs"].map(
        async (id) => (await p.locator(id).boundingBox())!,
      ),
    );
    expect(
      message.y >= menu.y + menu.height || message.x + message.width <= menu.x,
    ).toBe(true);
    await p.waitForTimeout(300);
    await p.screenshot({ path: `test-results/copied-${width}.png` });
    await context.close();
  }
});
test("marks above the scene never stop panning or zooming", async ({
  page: p,
}) => {
  await expect(p.locator("#you")).toBeHidden();
  await p.evaluate(() => {
    document.body.dataset.menus = "0";
    addEventListener("contextmenu", (ev) => {
      if (!ev.defaultPrevented) document.body.dataset.menus = "1";
    });
  });
  const pan = async (selector: string) => {
    const label = p.locator(selector).first();
    const from = (await label.boundingBox())!,
      x = from.x + from.width / 2,
      y = from.y + from.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down({ button: "right" });
    await p.mouse.move(x + 60, y + 30, { steps: 5 });
    await p.mouse.up({ button: "right" });
    await p.waitForTimeout(500);
    const to = (await label.boundingBox())!;
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(25);
  };
  await show(p, "top");
  await pan("#you");
  await expect(p.locator("#pegman")).toBeHidden();
  await expect(p.locator("#top")).toHaveAttribute("aria-pressed", "true");
  await p.click("#fit");
  await p.waitForTimeout(750);
  await click(p, ...table);
  await p.waitForTimeout(300);
  await pan("#spin");
  await pan("#gaps button:visible");
  await p.keyboard.press("Escape");
  await p.click("#fit");
  await p.waitForTimeout(750);
  const you = (await p.locator("#you").boundingBox())!,
    name = () => p.locator("#names div").first().boundingBox();
  // Zooming keeps the point under the mouse, so something else moves.
  const far = (await name())!;
  await p.mouse.move(you.x + 17, you.y + 17);
  await p.mouse.wheel(0, -400);
  await p.waitForTimeout(500);
  const near = (await name())!;
  expect(Math.hypot(near.x - far.x, near.y - far.y)).toBeGreaterThan(8);
  // A pin in 3D.
  await p.click("#fit");
  await p.waitForTimeout(750);
  await p.click("#pin");
  await click(p, 3.4, 3.3);
  await p.fill("#comment", "Here");
  await p.click("#closeCard");
  await show(p, "orbit");
  await expect(p.locator("#you")).toBeHidden();
  await pan("#pins button");
  await expect(p.locator("#card")).toBeHidden();
  expect(await p.evaluate(() => document.body.dataset.menus)).toBe("0");
});
