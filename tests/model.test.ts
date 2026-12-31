import { test, expect } from "vitest";
import {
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
  expect(parse(JSON.stringify(legacy)).variants[0].notes).toEqual([]);
});
import { checkBudget } from "../scripts/agents";
test("agent guidance budgets count shared text across files", () => {
  expect(checkBudget("example", ["a b", "c"], 3)).toBe(3);
  expect(() => checkBudget("example", ["a b", "c"], 2)).toThrow(/example/);
});
