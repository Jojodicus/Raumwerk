import { test, expect } from "vitest";
import {
  attachedPose,
  canEdit,
  align,
  transform,
  motion,
  residual,
  validate,
} from "../src/core/model";
import { apartment } from "../src/rooms/assembly";
import { lounge, bedroom } from "../src/rooms/demo";
import { opening } from "../src/components/kit";
import { initial, fork, parse, powered } from "../src/persistence/state";
import { physics, colliderPose } from "../src/physics/world";
import { validateAgents } from "../scripts/agents";
test("rotation and room placement", () => {
  expect(
    transform({ p: [1, 0, 1], yaw: Math.PI / 2 }, [1, 0, 0])[2],
  ).toBeCloseTo(0);
  const a = lounge().ports[0],
    b = bedroom().ports[0];
  expect(transform(align(a, b), b.p)).toEqual(a.p);
  expect(() => align(a, a)).toThrow();
});
test("measurements and conflicts", () => {
  const r = lounge();
  const m = {
    ...r.measures[0],
    id: "total",
    sum: ["width", "depth"],
    value: 8.6,
  };
  r.measures.push(m);
  validate(r);
  m.value += 0.02;
  expect(residual(m, r.measures)).toBeCloseTo(0.02);
  expect(() => validate(r)).toThrow();
});
test("duplicate IDs", () => {
  const r = lounge();
  r.items.push(r.items[0]);
  expect(() => validate(r)).toThrow();
});
test("opening clear width", () =>
  expect(opening(4, 3, 0.2, 1, 2)[0].size[0]).toBe(1.5));
test("hinge and collider limit", () => {
  const door = lounge().items.find((i) => i.action === "door")!;
  const pose = motion(door, 2);
  expect(pose.yaw).toBe(0);
  expect(colliderPose(pose, door.parts[0]).position.x).toBeCloseTo(
    door.p[0] + 0.5,
  );
});
test("variants, serialization and switch", () => {
  const s = initial();
  fork(s, "A");
  s.variants[1].actions.switch = false;
  expect(powered(lounge().links, "lamp", s.variants[1].actions, "")).toBe(
    false,
  );
  expect(s.variants[0].actions).toEqual({});
  expect(parse(JSON.stringify(s))).toEqual(s);
  expect(() => parse("{}")).toThrow();
});
test("walk", async () => {
  const sim = await physics();
  const syncs = apartment.flatMap(({ room, pose }) =>
    room.items.flatMap((i) =>
      i.parts
        .filter((b) => b.solid)
        .map((b) => {
          const sync = sim.add(b, !!i.action);
          return (t: number) => {
            const a = motion(i, t);
            sync({ p: transform(pose, a.p), yaw: pose.yaw + a.yaw }, true);
          };
        }),
    ),
  );
  for (let t = 0; t < 270; t++) {
    syncs.forEach((f) => f(t > 120 ? 1 : 0));
    sim.move(2, 0);
    if (t === 119) expect(sim.position().x).toBeCloseTo(4.41, 1);
  }
  expect(sim.position().x).toBeGreaterThan(5);
  sim.world.free();
});
test("skills", () => expect(validateAgents()).toBeGreaterThanOrEqual(13));
import { deriveSum, priority } from "../src/core/model";
test("historical plans cannot displace current measurements", () => {
  const manual = {
    ...lounge().measures[0],
    source: "manual" as const,
    confirmed: true,
  };
  expect(priority(manual)).toBeLessThan(
    priority({ ...manual, source: "drawing", confirmed: false }),
  );
  expect(deriveSum("double", [manual, manual]).value).toBeCloseTo(9.2);
});
test("drawer travels along its local normal", () => {
  const drawer = lounge().items.find((i) => i.action === "drawer")!;
  expect(motion({ ...drawer, yaw: Math.PI / 2 }, 1).p[0]).toBeCloseTo(
    drawer.p[0] + 0.38,
  );
  expect(motion(drawer, -1).p).toEqual(drawer.p);
});
test("previous projects gain an empty notebook", () => {
  const legacy = {
    version: 1,
    active: 0,
    variants: [{ name: "Home", actions: {}, edits: {} }],
  };
  expect(parse(JSON.stringify(legacy)).notes).toEqual([]);
});
import { checkBudget } from "../scripts/agents";
test("agent guidance budgets count shared text across files", () => {
  expect(checkBudget("example", ["a b", "c"], 3)).toBe(3);
  expect(() => checkBudget("example", ["a b", "c"], 2)).toThrow(/example/);
});
test("an extending leaf slides clear before lifting and follows the saved target", () => {
  const leaf = {
    ...lounge().items[0],
    p: [1, 0, 0] as [number, number, number],
    yaw: 0,
    extension: {
      table: "table",
      shift: [-0.5, 0, 0] as [number, number, number],
      lift: 0.05,
    },
  };
  const half = {
    ...leaf,
    extension: { ...leaf.extension, lift: 0, beforeLift: true },
  };
  expect(motion(half, 0.8).p).toEqual(motion(half, 1).p);
  expect(motion(leaf, 0.4).p).toEqual([0.75, 0, 0]);
  expect(motion(leaf, 0.8).p).toEqual([0.5, 0, 0]);
  const state = initial();
  fork(state, "Dinner");
  state.variants[1].actions["living/table"] = true;
  const restored = parse(JSON.stringify(state));
  expect(
    restored.variants.map(
      (v) => motion(leaf, Number(v.actions["living/table"] ?? false)).p,
    ),
  ).toEqual([
    [1, 0, 0],
    [0.5, 0.05, 0],
  ]);
});
test("resized furniture changes its collider and releases it on removal", async () => {
  const sim = await physics();
  try {
    const { box } = await import("../src/components/kit");
    const sync = sim.add(box([1, 0.5, 1], "#ffffff", [0.5, 0.25, 0]));
    const pose = { p: [0, 0, 0] as [number, number, number], yaw: 0 };
    const hit = () => {
      sim.world.step();
      return sim.world.colliders
        .getAll()
        .some((c) => c.containsPoint({ x: 1.75, y: 0.25, z: 0 }));
    };
    sync(pose, true, [2, 1, 1]);
    expect(hit()).toBe(true);
    sync(pose, true);
    expect(hit()).toBe(false);
    sync.dispose();
    expect(sim.world.colliders.len()).toBe(1);
  } finally {
    sim.world.free();
  }
});
test("furniture can be placed by default and drawers need a case", () => {
  const r = lounge();
  const drawer = r.items.find((i) => i.action === "drawer")!;
  expect(drawer.parent).toBe("cabinet");
  delete drawer.parent;
  expect(() => validate(r)).toThrow(/drawer/i);
});
test("layout policy works for imported items without an explicit edit flag", () => {
  const r = lounge();
  for (const i of apartment.flatMap((a) => a.room.items)) {
    if (["Furniture", "Lighting", "Decoration"].includes(i.layer) && !i.parent)
      expect(canEdit(i), i.id).toBe(true);
  }
  const cabinet = r.items.find((i) => i.id === "cabinet")!;
  expect(canEdit(cabinet)).toBe(true);
  expect(canEdit(r.items.find((i) => i.id === "floor")!)).toBe(false);
  const plant = r.items.find((i) => i.id === "plant")!;
  plant.editable = false;
  expect(() => validate(r)).toThrow(/fixed furnishing/);
  plant.fixedReason = "Part of the wall";
  validate(r);
});
test("drawer follows a rotated and resized cabinet while retaining its own travel", () => {
  const r = lounge();
  const drawer = r.items.find((i) => i.action === "drawer")!;
  const base = r.items.find((i) => i.id === drawer.parent)!;
  for (const t of [0, 0.5, 1]) {
    const placed = attachedPose(
      motion(drawer, t),
      base,
      { p: [2, 0, 1], yaw: Math.PI / 2 },
      [1.2, 1.1, 1.5],
    );
    expect(placed.p[0]).toBeCloseTo(2 + t * 0.38 * 1.5);
    expect(placed.p[1]).toBeCloseTo(0.65 * 1.1);
    expect(placed.p[2]).toBeCloseTo(1);
    expect(placed.yaw).toBeCloseTo(Math.PI / 2);
  }
});
