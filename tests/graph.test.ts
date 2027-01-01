import { expect, test } from "vitest";
import { box, item, slab, wallRun } from "../src/components/kit";
import { corners, validate, type Port, type Room } from "../src/core/model";
import { physics } from "../src/physics/world";
import { assemble, away, footprints } from "../src/rooms/assembly";
import { geometry, projectBoards } from "../src/rendering/geometry";
const port = (id: string, x: number, z: number, yaw: number, to?: string) =>
  ({
    id,
    to,
    owner: !!to,
    type: "door",
    p: [x, 0, z],
    yaw,
    width: 0.9,
    height: 2,
    depth: 0.2,
    sill: 0,
  }) as Port;
// Square rooms of 3 m. Port centres lie half a wall outside.
const north = Math.PI,
  south = 0,
  east = Math.PI / 2,
  west = -Math.PI / 2;
const room = (id: string, ports: Port[]): Room => ({
  id,
  name: id,
  origin: "",
  measures: [],
  references: [],
  unknowns: [],
  links: [],
  ports,
  items: [
    item("floor", "Floor", [1.5, -0.05, 1.5], [box([3, 0.1, 3], "#888888")]),
  ],
});
const ring = (last = 1.5) =>
  [
    room("a", [
      port("e", 3.1, 1.5, east, "b/w"),
      port("s", 1.5, 3.1, south, "c/n"),
    ]),
    room("b", [port("w", -0.1, 1.5, west), port("s", 1.5, 3.1, south, "d/n")]),
    room("c", [port("n", 1.5, -0.1, north), port("e", 3.1, last, east, "d/w")]),
    room("d", [port("n", 1.5, -0.1, north), port("w", -0.1, 1.5, west)]),
  ] as const;
test("rooms join in a ring and must close", () => {
  const placed = assemble(...ring());
  const at = placed.map(({ pose }) => pose.p.map((v) => +v.toFixed(6) + 0));
  expect(at).toEqual([
    [0, 0, 0],
    [3.2, 0, 0],
    [0, 0, 3.2],
    [3.2, 0, 3.2],
  ]);
  expect(() => assemble(...ring(1.6))).toThrow("do not meet");
});
test("unknown, loose and repeated openings are rejected", () => {
  const a = room("a", [port("e", 3.1, 1.5, east, "x/w")]);
  expect(() => assemble(a)).toThrow("Unknown opening");
  const [b, c, , d] = ring();
  expect(() => assemble(b, c, d)).toThrow("Unknown opening");
  const lone = room("lone", []);
  const joined = room("j", [port("e", 3.1, 1.5, east, "k/w")]);
  const k = room("k", [port("w", -0.1, 1.5, west)]);
  expect(() => assemble(joined, k, lone)).toThrow("without a joined opening");
});
test("footprints tell rooms apart", () => {
  const [a, b] = footprints(assemble(...ring()));
  expect(away(a, 1, 1)).toBe(0);
  expect(away(b, 1, 1)).toBeCloseTo(2.2);
});
test("walls follow a sloped ceiling around openings", () => {
  const parts = wallRun(
    4,
    2.5,
    0.2,
    [{ from: 1, to: 2, sill: 0.8, top: 1.4, topEnd: 1.6 }],
    [
      [0, 1.5],
      [2, 2.5],
      [4, 2.5],
    ],
  );
  const heightAt = (x: number, y: number) =>
    parts.some((b) => {
      const o = b.outline ?? [
        [-b.size[0] / 2, -b.size[1] / 2],
        [b.size[0] / 2, -b.size[1] / 2],
        [b.size[0] / 2, b.size[1] / 2],
        [-b.size[0] / 2, b.size[1] / 2],
      ];
      return o.every(([u, v], i) => {
        const [p, q] = o[(i + 1) % o.length];
        const [dx, dy] = [x - b.offset[0], y - b.offset[1]];
        return (p - u) * (dy - v) - (q - v) * (dx - u) >= 0;
      });
    });
  for (const [x, y, solid] of [
    [0.5, 1.7, true],
    [0.5, 1.8, false],
    [1.5, 0.7, true],
    [1.5, 1.45, false],
    [1.5, 1.55, true],
    [1.5, 2.2, true],
    [1.5, 2.3, false],
    [3, 2.45, true],
  ] as [number, number, boolean][])
    expect(heightAt(x, y), `${x}/${y}`).toBe(solid);
});
test("outlined parts match in picture and physics", async () => {
  const part = slab(
    [
      [0, 0],
      [2, 0],
      [0, 2],
    ],
    0.4,
    0.2,
  );
  const g = geometry(part);
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const points = corners(part);
  for (const k of [0, 1, 2]) {
    const v = points.map((p) => p[k]),
      axis = (["x", "y", "z"] as const)[k];
    expect(b.min[axis]).toBeCloseTo(Math.min(...v));
    expect(b.max[axis]).toBeCloseTo(Math.max(...v));
  }
  const sim = await physics({ x: 1.8, z: 1.8 });
  sim.add(part)({ p: [0, 0, 0], yaw: 0 }, true);
  sim.world.step();
  // The missing corner is free. The solid one stops the walker.
  for (let i = 0; i < 90; i++) sim.move(-1, -1);
  const p = sim.position();
  expect(p.x + p.z).toBeGreaterThan(2);
  sim.world.free();
});
test("solid outlines must be convex", () => {
  const dent = slab(
    [
      [0, 0],
      [2, 0],
      [0.5, 0.5],
      [0, 2],
    ],
    0.1,
  );
  const r = room("r", []);
  r.items.push(item("dent", "Dent", [0, 0, 0], [dent]));
  expect(() => validate(r)).toThrow("dent");
  r.items = [item("dent", "Dent", [0, 0, 0], [{ ...dent, solid: false }])];
  expect(() => validate(r)).not.toThrow();
});
test("wood floor UVs meet across a box and triangular infill", () => {
  const parts = [
    box([2, 0.12, 1], "#ffffff", [1, 0, 0.5]),
    slab(
      [
        [2, 0],
        [3, 1],
        [2, 1],
      ],
      0.12,
      0,
    ),
  ];
  for (const part of parts) {
    const g = geometry({ ...part, surface: "wood" });
    projectBoards(g, part.offset);
    const { uv } = g.attributes;
    const points = Array.from({ length: uv.count }, (_, i) => [
      uv.getX(i),
      uv.getY(i),
    ]);
    expect(points).toContainEqual([2, 0]);
    expect(points).toContainEqual([2, 1]);
    expect(points).not.toContainEqual([3, 0]);
    g.dispose();
  }
});
test("a turned threshold continues the same board coordinates", () => {
  const g = geometry({ ...box([1, 0.16, 0.25], "#fff"), surface: "wood" });
  projectBoards(g, [3, 0, 2], Math.PI / 2);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    expect(uv.getX(i)).toBeCloseTo(3 + position.getZ(i));
    expect(uv.getY(i)).toBeCloseTo(2 - position.getX(i));
  }
  g.dispose();
});
