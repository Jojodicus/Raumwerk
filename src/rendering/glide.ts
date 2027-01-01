import * as T from "three";
import type { Entity } from "./entities";
type Pose = { p: T.Vector3; yaw: number };
const time = 260;
const pose = (g: T.Object3D): Pose => ({
  p: g.position.clone(),
  yaw: g.rotation.y,
});
const between = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));
// Furniture that is put somewhere else at once, by undo, a turn or another
// layout, travels there in the picture. Everything else already works with the
// new place.
export function gliding(moved: (at: T.Vector3) => void) {
  const known = new Map<string, Pose>(),
    trips = new Map<string, { from: Pose; start: number }>();
  const seen = (id: string, to: Pose, now: number): Pose => {
    const trip = trips.get(id);
    if (!trip) return to;
    const k = 1 - (1 - T.MathUtils.clamp((now - trip.start) / time, 0, 1)) ** 3;
    return {
      p: trip.from.p.clone().lerp(to.p, k),
      yaw: trip.from.yaw + between(trip.from.yaw, to.yaw) * k,
    };
  };
  return {
    get running() {
      return !!trips.size;
    },
    // Draws with everything where it is on its way. Not what a hand holds.
    during(list: Entity[], now: number, still: boolean, draw: () => void) {
      const jumped = new Set<string>(),
        // Attached parts follow their piece.
        order = [...list].sort((a, b) => Number(!!a.owner) - Number(!!b.owner));
      for (const { g, id, item, owner } of order) {
        const trip = trips.get(id);
        if (trip && (still || now - trip.start >= time)) {
          trips.delete(id);
          moved(g.position);
        }
        const next = pose(g),
          last = known.get(id);
        known.set(id, next);
        if (!last || still || !g.visible) continue;
        // Doors and drawers have a movement of their own.
        if (item.action && !(owner && jumped.has(owner))) continue;
        if (
          last.p.distanceTo(next.p) < 0.03 &&
          Math.abs(between(last.yaw, next.yaw)) < 0.09
        )
          continue;
        jumped.add(id);
        trips.set(id, { from: seen(id, last, now), start: now });
      }
      if (!trips.size) return draw();
      const back: (() => void)[] = [];
      for (const { g, id } of list) {
        if (!trips.has(id)) continue;
        const to = known.get(id)!,
          at = seen(id, to, now);
        g.position.copy(at.p);
        g.rotation.y = at.yaw;
        moved(g.position);
        back.push(() => {
          g.position.copy(to.p);
          g.rotation.y = to.yaw;
          g.updateMatrixWorld();
        });
      }
      draw();
      for (const restore of back) restore();
    },
  };
}
