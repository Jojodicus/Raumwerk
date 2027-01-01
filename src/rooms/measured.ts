import {
  canEdit,
  corners,
  transform,
  type Item,
  type Part,
  type Pose,
  type Room,
  type V,
} from "../core/model.ts";
import { area, distance } from "../core/outline.ts";
import { gaps, type Block, type Flat } from "../core/space.ts";
import { footprints } from "./assembly.ts";
type Placed = { room: Room; pose: Pose };
const cm = (n: number) => +(n * 100).toFixed(1),
  metres = (n: number) => +n.toFixed(3);
const sides = ["+x", "+z", "-x", "-z"];
const range = (n: number[]) => [Math.min(...n), Math.max(...n)];
// The upright volume around parts, in assembly coordinates.
function block(room: Pose, pieces: { item: Item; parts: Part[] }[]): Block {
  const points = pieces.flatMap(({ item, parts }) => {
    // The box of a whole piece, which turns with it.
    const all = parts.flatMap((b) =>
      (b.outline
        ? corners(b)
        : [-1, 1].flatMap((x) =>
            [-1, 1].flatMap((y) =>
              [-1, 1].map((z): V => [
                (x * b.size[0]) / 2,
                (y * b.size[1]) / 2,
                (z * b.size[2]) / 2,
              ]),
            ),
          )
      ).map((c) => c.map((n, k) => n + b.offset[k]) as V),
    );
    return all.map((p) => transform(room, transform(item, p)));
  });
  const [lo, hi] = range(points.map((p) => p[1]));
  return { corners: points.map(([x, , z]): Flat => [x, z]), lo, hi };
}
// What a tape measure would say about a room: its size, openings and pieces
// with the free space around them. Places are metres in the room, sizes and
// distances centimetres.
export function measured(home: Placed[], id: string, only?: string) {
  const found = home.find((h) => h.room.id === id);
  if (!found)
    throw Error(
      `No room ${id}. Rooms: ${home.map((h) => h.room.id).join(", ")}`,
    );
  const { room, pose } = found,
    { outlines } = footprints([found])[0];
  const inside = ([x, , z]: V) => {
    const [u, , v] = transform({ p: [0, 0, 0], yaw: -pose.yaw }, [
      x - pose.p[0],
      0,
      z - pose.p[2],
    ]);
    return { x: metres(u), z: metres(v) };
  };
  const local = outlines.flat().map(([x, z]) => inside([x, 0, z])),
    [x0, x1] = range(local.map((p) => p.x)),
    [z0, z1] = range(local.map((p) => p.z));
  const whole = (i: Item) => i.parent ?? i.extension?.table;
  const family = (r: Room, i: Item) =>
    r.items.filter((o) => o === i || whole(o) === i.id);
  // Pieces can stand in another room than the one they belong to.
  const here = home.flatMap((h) =>
    h.room.items
      .filter((i) => canEdit(i) && !whole(i))
      .filter((i) => {
        const [x, , z] = transform(h.pose, i.p);
        return outlines.some((o) => distance(o, x, z) === 0);
      })
      .map((item) => ({ ...h, item })),
  );
  const obstacles = (r: Room, i: Item) => {
    const own = new Set(family(r, i));
    return home.flatMap((h) =>
      h.room.items
        .filter((o) => !own.has(o) && !/^(floor|ceiling)/.test(o.id))
        .flatMap((o) =>
          o.parts
            .filter(
              (b) =>
                b.solid &&
                (!b.shape || b.shape === "pot") &&
                !b.turn &&
                !b.tilt,
            )
            .map((b) => block(h.pose, [{ item: o, parts: [b] }])),
        ),
    );
  };
  const pieces = here
    .filter(({ room: r, item }) => !only || r.id + "/" + item.id === only)
    .map(({ room: r, pose: at, item }) => {
      const own = block(
        at,
        family(r, item).map((o) => ({ item: o, parts: o.parts })),
      );
      const flat = block({ p: [0, 0, 0], yaw: 0 }, [
        { item: { ...item, yaw: 0 }, parts: item.parts },
      ]);
      const [wide, deep] = [0, 1].map((k) => {
        const [a, b] = range(flat.corners.map((c) => c[k]));
        return b - a;
      });
      const free = gaps(own, obstacles(r, item), outlines, pose.yaw);
      return {
        id: r.id + "/" + item.id,
        name: item.name,
        ...inside(transform(at, item.p)),
        turn: Math.round(((item.yaw + at.yaw - pose.yaw) * 180) / Math.PI),
        size: { width: cm(wide), depth: cm(deep), height: cm(own.hi - own.lo) },
        free: Object.fromEntries(
          free.flatMap((n, k) =>
            Number.isFinite(n) ? [[sides[k], cm(n)]] : [],
          ),
        ),
      };
    });
  if (only && !pieces.length)
    throw Error(
      `No piece ${only} in ${id}. There: ${here
        .map((h) => h.room.id + "/" + h.item.id)
        .join(", ")}`,
    );
  return {
    room: id,
    name: room.name,
    size: { x: cm(x1 - x0), z: cm(z1 - z0), area: +area(outlines).toFixed(2) },
    from: { x: x0, z: z0 },
    to: { x: x1, z: z1 },
    ...(!only && {
      openings: room.ports.map((p) => ({
        id: p.id,
        type: p.type,
        ...inside(transform(pose, p.p)),
        width: cm(p.width),
        height: cm(p.height),
        sill: cm(p.sill),
      })),
    }),
    pieces,
  };
}
