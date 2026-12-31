import {
  transform,
  type Item,
  type Part,
  type Pose,
  type Room,
} from "./model.ts";
type Placed = { room: Room; pose: Pose };
type Box = { id: string; item: Item; part: Part; lo: number[]; hi: number[] };
export type Finding = {
  kind: "flicker" | "clash";
  items: string[];
  // The same two, as room/item.
  ids: string[];
  at: number[];
};
// Axis-aligned boxes in the closed state. Curved and turned parts are skipped.
function boxes(list: Placed[]) {
  const out: Box[] = [];
  for (const { room, pose } of list)
    for (const item of room.items) {
      if (item.extension?.guest) continue;
      const yaw = pose.yaw + item.yaw,
        s = Math.abs(Math.sin(yaw));
      if (s > 0.001 && s < 0.999) continue;
      for (const part of item.parts) {
        if (part.shape || part.round || part.turn || part.tilt) continue;
        const [x, y, z] = part.size,
          size = s > 0.5 ? [z, y, x] : [x, y, z],
          c = transform(pose, transform(item, part.offset));
        out.push({
          id: room.id + "/" + item.id,
          item,
          part,
          lo: c.map((v, k) => v - size[k] / 2),
          hi: c.map((v, k) => v + size[k] / 2),
        });
      }
    }
  return out;
}
const clear = (b: Part) => b.surface === "glass";
// Furniture stands on rugs.
const soft = (b: Part) => b.surface === "rug";
const structural = (i: Item) =>
  !!i.cut || (i.layer === "Architecture" && i.parts.some((b) => b.solid));
export function audit(list: Placed[]): Finding[] {
  const all = boxes(list),
    found = new Map<string, Finding>();
  const add = (kind: Finding["kind"], a: Box, b: Box, at: number[]) => {
    const items = [a.item.name, b.item.name],
      ids = [a.id, b.id];
    const key = kind + ids.join();
    if (!found.has(key))
      found.set(key, { kind, items, ids, at: at.map((v) => +v.toFixed(2)) });
  };
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i],
        b = all[j];
      const lo = a.lo.map((v, k) => Math.max(v, b.lo[k])),
        hi = a.hi.map((v, k) => Math.min(v, b.hi[k])),
        span = hi.map((v, k) => v - lo[k]);
      if (span.some((v) => v < -0.0005)) continue;
      const middle = lo.map((v, k) => (v + hi[k]) / 2);
      // Two finishes on one plane, facing the same way and open to view.
      if (a.part.color !== b.part.color || a.part.surface !== b.part.surface)
        for (let k = 0; k < 3; k++)
          for (const side of [-1, 1]) {
            const p = side < 0 ? a.lo[k] : a.hi[k],
              q = side < 0 ? b.lo[k] : b.hi[k];
            const [u, v] = [0, 1, 2].filter((n) => n !== k);
            if (Math.abs(p - q) > 0.0004 || span[u] < 0.002 || span[v] < 0.002)
              continue;
            if (span[u] * span[v] < 0.0002) continue;
            const eye = [...middle];
            eye[k] = p + side * 0.002;
            const hidden = all.some(
              (o) =>
                !clear(o.part) &&
                o.lo.every((n, m) => eye[m] > n && eye[m] < o.hi[m]),
            );
            // Undersides at floor level are never seen.
            if (!hidden && !(k === 1 && side < 0 && p < 0.02))
              add("flicker", a, b, eye);
          }
      if (
        a.item !== b.item &&
        !soft(a.part) &&
        !soft(b.part) &&
        !structural(a.item) &&
        !structural(b.item) &&
        Math.min(...span) > 0.005
      )
        add("clash", a, b, middle);
    }
  return [...found.values()];
}
export const describe = ({ kind, items, at }: Finding) =>
  (kind === "flicker"
    ? "Overlapping surfaces flicker: "
    : "Objects run into each other: ") +
  [...new Set(items)].join(" and ") +
  " at " +
  at.join(" / ");
