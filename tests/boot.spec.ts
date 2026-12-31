import { expect, test } from "@playwright/test";
test("a broken model shows a calm page and comes back", async ({ page: p }) => {
  const model = "**/rooms/project.ts*";
  await p.route(model, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: 'throw Error("Hall: no such room"); export const project = 0',
    }),
  );
  await p.goto("http://localhost:5183");
  await expect(p.getByRole("heading")).toHaveText(
    "Your assistant is still working on the model",
  );
  await expect(p.locator("#problem")).toContainText("Hall: no such room");
  await p.unroute(model);
  await p.reload();
  await p.waitForSelector("canvas[data-ready]");
  await expect(p.locator("#problem")).toHaveCount(0);
});
