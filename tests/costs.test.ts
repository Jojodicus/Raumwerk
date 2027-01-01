import { expect, test } from "vitest";
import { costs, euros } from "../src/core/costs";
import { duplicate, validate, type Item } from "../src/core/model";
import { lounge } from "../src/rooms/demo";
const thing = (id: string, more: Partial<Item> = {}): Item => ({
  id,
  name: id,
  layer: "Furniture",
  p: [0, 0, 0],
  yaw: 0,
  parts: [],
  ...more,
});
const sum = (...items: Item[]) =>
  costs(items.map((item) => ({ id: "a/" + item.id, room: "a", item }))).get(
    "a",
  )!;
const chair = { name: "Chair", price: 19.99 };
test("equal products share a line, rooms add up to the cent", () => {
  const { lines, total, unpriced } = sum(
    thing("one", { product: chair }),
    thing("two", { product: { ...chair } }),
    thing("three", { product: chair }),
    thing("lamp", { product: { url: "https://example.com" } }),
    thing("art"),
    thing("wall", { layer: "Architecture" }),
  );
  expect(lines.map((l) => [l.name, l.count])).toEqual([
    ["Chair", 3],
    ["lamp", 1],
  ]);
  expect(total).toBe(59.97);
  expect(unpriced).toBe(2);
  expect([euros(total), euros(249)]).toEqual(["€59.97", "€249"]);
});
test("a table counts once, its guest seats are the spare chairs", () => {
  const extension = { table: "table" };
  const { total, unpriced } = sum(
    thing("table", { action: "extend", product: { price: 100 } }),
    thing("leaf", { action: "extend", extension }),
    thing("seat", { extension, product: chair }),
    thing("guest", {
      extension: { ...extension, guest: true },
      product: chair,
    }),
    thing("spare", { storedFor: "table", product: chair }),
  );
  expect(total).toBe(139.98);
  expect(unpriced).toBe(0);
});
test("a copied table brings its chairs", () => {
  const room = lounge(),
    table = thing("t", { action: "extend", product: { price: 100 } });
  room.items.push(
    table,
    thing("seat", { extension: { table: "t" }, product: chair }),
  );
  const copy = duplicate(room, table, "added-1", [0, 0, 0]);
  expect(sum(copy).total).toBe(119.99);
});
test("bad links and prices are refused", () => {
  for (const product of [
    { url: "javascript:alert(1)" },
    { price: -1 },
    { price: NaN },
    { seen: "yesterday" },
  ]) {
    const room = lounge();
    room.items.push(thing("x", { product }));
    expect(() => validate(room)).toThrow("Invalid product");
  }
});
