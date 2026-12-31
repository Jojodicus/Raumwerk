import { expect, test } from "vitest";
import {
  edge,
  gaps,
  reach,
  settle,
  shift,
  type Block,
  type Flat,
} from "../src/core/space";
const rect = (x: number, z: number, w: number, d: number): Flat[] => [
  [x, z],
  [x + w, z],
  [x + w, z + d],
  [x, z + d],
];
const block = (corners: Flat[], lo = 0, hi = 1): Block => ({ corners, lo, hi });
const room = [rect(0, 0, 4, 3)];
test("clearances run to the walls in room directions", () => {
  const free = gaps(block(rect(1, 1, 1, 0.5)), [], room, 0);
  [2, 1.5, 1, 1].forEach((v, i) => expect(free[i]).toBeCloseTo(v));
  const turned = gaps(block(rect(1, 1, 1, 0.5)), [], room, Math.PI / 2);
  // A quarter turn maps local right to world -Z.
  [1, 2, 1.5, 1].forEach((v, i) => expect(turned[i]).toBeCloseTo(v));
});
test("joined floor pieces are one room, separate ones are not", () => {
  const joined = [rect(0, 0, 2, 3), rect(2, 0, 2, 1)];
  expect(reach(joined, [1, 0.5], [1, 0])).toBeCloseTo(3);
  expect(reach(joined, [1, 2], [1, 0])).toBeCloseTo(1);
  expect(
    reach([rect(0, 0, 2, 3), rect(2.3, 0, 1, 3)], [1, 1], [1, 0]),
  ).toBeCloseTo(1);
  expect(reach(joined, [9, 9], [1, 0])).toBeNaN();
});
test("slanted walls limit the closest corner", () => {
  const slanted = [
    [
      [0, 0],
      [4, 0],
      [2, 3],
      [0, 3],
    ],
  ];
  const [right] = gaps(block(rect(0, 2, 1, 1)), [], slanted, 0);
  expect(right).toBeGreaterThan(1);
  expect(right).toBeLessThan(1.05);
});
test("obstacles count only at the same height", () => {
  const self = block(rect(0, 1, 1, 1));
  const lamp = block(rect(2, 1, 0.5, 0.5), 2, 2.4),
    shelf = block(rect(2.5, 1, 0.5, 0.5));
  expect(gaps(self, [lamp, shelf], room, 0)[0]).toBeCloseTo(1.5);
});
test("furniture snaps to near walls and never ends inside one", () => {
  expect(settle(block(rect(0.05, 1, 1, 1)), [], room, 0)[0]).toBeCloseTo(-0.05);
  const pushed = settle(block(rect(3.4, 2.4, 1, 1)), [], room, 0);
  expect(pushed[0]).toBeCloseTo(-0.4);
  expect(pushed[1]).toBeCloseTo(-0.4);
  expect(settle(block(rect(1.5, 1, 1, 1)), [], room, 0)).toEqual([0, 0]);
  // Wider than the room. Leave it to the user.
  expect(settle(block(rect(-1, 1, 6, 0.5)), [], room, 0)[0]).toBe(0);
});
test("the clearance starts at the middle of its side", () => {
  const { point, along } = edge(block(rect(1, 1, 1, 0.5)), 2, 0);
  expect(point[0]).toBeCloseTo(1);
  expect(point[1]).toBeCloseTo(1.25);
  expect(along[0]).toBeCloseTo(-1);
  expect(shift(block(rect(0, 0, 1, 1)), [1, 2]).corners[0]).toEqual([1, 2]);
});
