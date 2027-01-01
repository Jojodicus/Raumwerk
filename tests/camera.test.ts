import { test, expect } from "vitest";
import { physics } from "../src/physics/world";
import { box } from "../src/components/kit";
test("walking camera stays level at rest and over coplanar seams", async () => {
  const sim = await physics();
  for (const [x, w] of [
    [2.3, 4.6],
    [4.68, 0.16],
    [6.56, 3.6],
  ]) {
    sim.add(box([w, 0.16, 4], "#aaa"))({ p: [x, -0.08, 2], yaw: 0 }, true);
  }
  sim.spawn();
  const samples = (vx: number) =>
    Array.from({ length: 120 }, () => {
      sim.move(vx, 0);
      return sim.cameraPosition(1, 1.65).y;
    });
  const idle = samples(0),
    walk = samples(2.15);
  expect(sim.position().x).toBeGreaterThan(7);
  sim.world.free();
  for (const v of [idle, walk])
    expect(Math.max(...v) - Math.min(...v)).toBeLessThan(0.0001);
});
test("camera interpolates movement and follows a raised floor without respawn drift", async () => {
  const sim = await physics();
  try {
    sim.add(box([5, 0.16, 4], "#aaa"))({ p: [2.5, -0.08, 2], yaw: 0 }, true);
    sim.add(box([3, 0.16, 4], "#aaa"))({ p: [6.5, 0.02, 2], yaw: 0 }, true);
    sim.spawn();
    for (let i = 0; i < 90; i++) sim.move(2, 0);
    const eye = sim.cameraPosition(0.5, 1.7);
    expect(eye.y).toBeCloseTo(1.8, 5);
    expect(eye.x).toBeCloseTo(sim.position().x - 1 / 60, 4);
    sim.spawn();
    expect(sim.cameraPosition(0, 1.7)).toEqual(sim.cameraPosition(1, 1.7));
  } finally {
    sim.world.free();
  }
});
test("a crouched body fits below an obstacle and rises only with headroom", async () => {
  const sim = await physics({ x: 1, z: 2 });
  try {
    sim.add(box([8, 0.16, 4], "#aaa"))({ p: [4, -0.08, 2], yaw: 0 }, true);
    sim.add(box([1, 0.2, 4], "#aaa"))({ p: [3, 1.3, 2], yaw: 0 }, true);
    sim.spawn();
    const go = (vx: number, n = 60) => {
      for (let i = 0; i < n; i++) sim.move(vx, 0);
    };
    go(2);
    expect(sim.position().x).toBeLessThan(2.4);
    expect(sim.crouch(true)).toBe(true);
    const { y } = sim.cameraPosition(1, 0);
    expect(y).toBeCloseTo(0, 2);
    go(1);
    expect(sim.position().x).toBeGreaterThan(2.8);
    expect(sim.crouch(false)).toBe(true);
    go(2);
    expect(sim.crouch(false)).toBe(false);
    go(0, 5);
    expect(sim.cameraPosition(1, 0).y).toBeCloseTo(0, 2);
  } finally {
    sim.world.free();
  }
});
