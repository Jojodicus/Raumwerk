import { expect, test } from "vitest";
import { audit, describe } from "../src/core/audit";
import {
  motion,
  swingsTowards,
  validate,
  type Item,
  type Room,
} from "../src/core/model";
import { initial, parse } from "../src/persistence/state";
import { apartment, assemble } from "../src/rooms/assembly";
import { lounge } from "../src/rooms/demo";
import { box, door, item, wall } from "../src/components/kit";
import { project as starter } from "../templates/home/model/project";
const pose = { p: [0, 0, 0] as [number, number, number], yaw: 0 };
const check = (...items: Item[]) =>
  audit([{ room: { ...lounge(), items } as Room, pose }]);
test("the demo and the starter are clean", () => {
  expect(audit(apartment).map(describe)).toEqual([]);
  expect(audit(assemble(...starter.rooms)).map(describe)).toEqual([]);
});
test("a sill level with the wall below it flickers", () => {
  const masonry = wall("w", [0, 0, 0], 0, [0, 0, 1], 1, 0.85, 0.3);
  const sill = (y: number) =>
    item("sill", "Sill", [0, y, 0], [box([1, 0.03, 0.4], "#ccbbaa")]);
  expect(check(masonry, sill(0.835)).map((f) => f.kind)).toEqual(["flicker"]);
  expect(check(masonry, sill(0.865))).toEqual([]);
});
test("a heater through a belt is a clash and touching is not", () => {
  const thing = (id: string, x: number, h = 1) =>
    item(id, id, [x, 1, 0], [box([0.5, h, h / 10], "#" + id)], "Heating");
  expect(check(thing("aaaaaa", 0), thing("bbbbbb", 0.4, 0.9))[0].kind).toBe(
    "clash",
  );
  expect(check(thing("aaaaaa", 0), thing("bbbbbb", 0.5))).toEqual([]);
});
test("a two-way door swings to both sides", () => {
  const leaf = door([0, 0, 0], 0, 0.8, 2);
  expect(motion(leaf, -1).yaw).toBe(0);
  // The kit leaf lies along X, others along Z.
  expect(swingsTowards(leaf, [0.4, 1, -1])).toBe(true);
  expect(swingsTowards(leaf, [0.4, 1, 1])).toBe(false);
  const along: Item = {
    ...leaf,
    parts: [box([0.04, 2, 0.8], "#ffffff", [0, 1, 0.4])],
  };
  expect(swingsTowards(along, [1, 1, 0.4])).toBe(true);
  expect(swingsTowards(along, [-1, 1, 0.4])).toBe(false);
  expect(motion({ ...leaf, swing: "both" }, -1).yaw).toBeCloseTo(-Math.PI / 2);
  const s = initial();
  s.variants[0].actions.door = "back";
  expect(parse(JSON.stringify(s))).toEqual(s);
});
test("a duplicate ID is named", () => {
  const r = lounge();
  r.items.push(r.items[0]);
  expect(() => validate(r)).toThrow(r.items[0].id);
});
