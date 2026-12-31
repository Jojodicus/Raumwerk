import {
  align,
  transform,
  validate,
  type Port,
  type Pose,
  type Project,
  type Room,
} from "../core/model.ts";
import { project } from "#project";
type Placed = { room: Room; pose: Pose };
// Joined openings must meet: one centre, opposite directions.
function closed(a: Placed, p: Port, b: Placed, q: Port) {
  const [x, y] = [transform(a.pose, p.p), transform(b.pose, q.p)];
  const turn = a.pose.yaw + p.yaw - b.pose.yaw - q.yaw;
  return (
    x.every((v, i) => Math.abs(v - y[i]) < 0.002) && Math.cos(turn) < -0.999
  );
}
export function assemble(...rooms: Project["rooms"]) {
  rooms.forEach(validate);
  if (new Set(rooms.map((r) => r.id)).size < rooms.length)
    throw Error("Duplicate room");
  const joins = rooms.flatMap((a) =>
    a.ports
      .filter((p) => p.to)
      .map((p) => {
        const [id, port] = p.to!.split("/"),
          b = rooms.find((r) => r.id === id),
          q = b?.ports.find((x) => x.id === port);
        if (!b || !q || a === b) throw Error("Unknown opening " + p.to);
        return { a, p, b, q };
      }),
  );
  if (!joins.length && rooms.length === 2)
    joins.push({
      a: rooms[0],
      p: rooms[0].ports[0],
      b: rooms[1],
      q: rooms[1].ports[0],
    });
  const used = joins.flatMap((j) => [j.p, j.q]);
  if (new Set(used).size < used.length) throw Error("Opening joined twice");
  const placed = new Map<Room, Placed>([
    [rooms[0], { room: rooms[0], pose: { p: [0, 0, 0], yaw: 0 } }],
  ]);
  const open = new Set(joins);
  while (open.size) {
    const next = [...open].find((j) => placed.has(j.a) || placed.has(j.b));
    if (!next) break;
    open.delete(next);
    const { a, p, b, q } = next;
    const [from, out, room, into] = placed.has(a) ? [a, p, b, q] : [b, q, a, p];
    const base = placed.get(from)!.pose,
      local = align(out, into);
    const pose = {
      p: transform(base, local.p),
      yaw: base.yaw + local.yaw,
    };
    if (!placed.has(room)) placed.set(room, { room, pose });
    else if (!closed(placed.get(a)!, p, placed.get(b)!, q))
      throw Error(`Openings do not meet: ${a.id}/${p.id} and ${b.id}/${q.id}`);
  }
  const loose = rooms.find((r) => !placed.has(r));
  if (loose) throw Error("Room without a joined opening: " + loose.id);
  return rooms.map((r) => placed.get(r)!);
}
export const apartment = assemble(...project.rooms);
// Distance to a convex outline on the floor plane. Zero inside.
function distance(outline: number[][], x: number, z: number) {
  let least = Infinity,
    sides = 0;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length];
    const [ux, uz] = [bx - ax, bz - az],
      t = ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz),
      k = Math.min(1, Math.max(0, t));
    least = Math.min(least, Math.hypot(ax + k * ux - x, az + k * uz - z));
    sides += Math.sign(ux * (z - az) - uz * (x - ax));
  });
  return Math.abs(sides) === outline.length ? 0 : least;
}
export type Footprint = { room: Room; outlines: number[][][] };
// Floor outlines in assembly coordinates.
export const footprints = (list: Placed[]): Footprint[] =>
  list.map(({ room, pose }) => ({
    room,
    outlines: room.items
      .filter((i) => /^floor/.test(i.id))
      .flatMap((i) =>
        i.parts.map((b) => {
          const [w, , d] = b.size;
          const flat =
            b.shape === "slab"
              ? b.outline!
              : [
                  [-w / 2, -d / 2],
                  [w / 2, -d / 2],
                  [w / 2, d / 2],
                  [-w / 2, d / 2],
                ];
          return flat.map(([u, v]) => {
            const [ox, , oz] = b.offset;
            const p = transform(pose, transform(i, [ox + u, 0, oz + v]));
            return [p[0], p[2]];
          });
        }),
      ),
  }));
export const away = (f: Footprint, x: number, z: number) =>
  Math.min(...f.outlines.map((o) => distance(o, x, z)));
export const floors = footprints(apartment);
export function roomAt(x: number, z: number) {
  return floors.reduce((a, b) => (away(b, x, z) < away(a, x, z) ? b : a)).room
    .name;
}
