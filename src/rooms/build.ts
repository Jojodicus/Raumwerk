import { furniture, type Kind } from "../components/catalog.ts";
import * as k from "../components/kit.ts";
import type { Item, Port, Project, Room, V } from "../core/model.ts";
// Walls are named as they lie on the plan.
export const sides = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof sides)[number];
// `at` runs along a wall from its left or top corner to the near edge, in the
// room that lists the piece. Without it the piece sits in the middle.
export type DoorSpec = {
  // A neighbour's ID, or the side of an outer wall.
  to: string;
  at?: number;
  width?: number;
  height?: number;
  // Which end of the opening carries the hinges, seen on the plan.
  hinge?: "start" | "end";
  // A passage without a leaf.
  open?: boolean;
  // For balconies and terraces.
  glass?: boolean;
};
export type WindowSpec = {
  wall: Side;
  at?: number;
  width?: number;
  height?: number;
  sill?: number;
};
export type FurnitureSpec = { kind: Kind; id?: string } & (
  | { wall: Side; at?: number }
  // Middle of the piece from the top left corner of the room. `turn` in
  // degrees. At zero the back faces the top wall.
  | { x: number; z: number; turn?: number }
);
export type RoomSpec = {
  id: string;
  name: string;
  // Clear sizes between finished faces, left to right and top to bottom.
  width: number;
  depth: number;
  height?: number;
  // Which of the sizes above were measured on site.
  measured?: ("width" | "depth" | "height")[];
  // Position on the plan next to an earlier room, top or left edges in line.
  // `shift` moves it down or to the right along the shared wall.
  rightOf?: string;
  leftOf?: string;
  below?: string;
  above?: string;
  shift?: number;
  // A door opens into the room that lists it. List each door once.
  doors?: (string | DoorSpec)[];
  windows?: (Side | WindowSpec)[];
  furniture?: FurnitureSpec[];
  // Rooms with a toilet, shower or bathtub get tiles by themselves.
  floor?: "wood" | "tiles";
  // Anything made by hand, in metres from the top left floor corner.
  items?: Item[];
};
export type HomeSpec = {
  title: string;
  // Browser storage key. Every home needs its own.
  storage: string;
  badge?: string;
  height?: number;
  innerWall?: number;
  outerWall?: number;
  // Measured spans over several rooms, walls between them included.
  spans?: { rooms: string[]; width?: number; depth?: number }[];
  rooms: RoomSpec[];
};
type Placed = RoomSpec & { height: number; x: number; z: number };
type Opening = {
  from: number;
  to: number;
  top: number;
  sill: number;
};
// A straight piece of wall in home coordinates. u runs along it, v across.
type Wall = {
  across: boolean;
  owner: Placed;
  side: Side;
  other?: Placed;
  from: number;
  to: number;
  // Without the corners.
  ends: [number, number];
  v: [number, number];
  height: number;
  openings: Opening[];
};
const reachOfWall = 0.6,
  eps = 1e-6;
const horizontal = (s: Side) => s === "top" || s === "bottom";
const positive = (s: Side) => s === "right" || s === "bottom";
const opposite = (s: Side) => sides[(sides.indexOf(s) + 2) % 4];
// Turns local +Z into the room.
const inward: Record<Side, number> = {
  top: 0,
  left: Math.PI / 2,
  bottom: Math.PI,
  right: -Math.PI / 2,
};
const metres = (n: number) => +n.toFixed(3) + " m";
// Extent of a room along and across one of its sides.
const along = (r: Placed, s: Side): [number, number] =>
  horizontal(s) ? [r.x, r.x + r.width] : [r.z, r.z + r.depth];
const face = (r: Placed, s: Side) =>
  along(r, horizontal(s) ? "left" : "top")[positive(s) ? 1 : 0];
function place(spec: HomeSpec, inner: number): Placed[] {
  const done: Placed[] = [];
  for (const r of spec.rooms) {
    if (!/^[a-z][a-z0-9-]*$/.test(r.id) || sides.includes(r.id as Side))
      throw Error(
        `Room ID "${r.id}": use lowercase letters, digits and hyphens, and none of ${sides.join(", ")}.`,
      );
    if (done.some((o) => o.id === r.id))
      throw Error(`Two rooms are called "${r.id}". Give each its own ID.`);
    const room = {
      ...r,
      height: r.height ?? spec.height ?? 2.5,
      x: 0,
      z: 0,
    };
    for (const key of ["width", "depth", "height"] as const)
      if (!(room[key] > 0.3 && room[key] < 100))
        throw Error(`${r.name}: ${key} ${room[key]} is not a size in metres.`);
    const [next, ...more] = (
      [
        ["right", r.rightOf],
        ["left", r.leftOf],
        ["bottom", r.below],
        ["top", r.above],
      ] as const
    ).filter(([, id]) => id);
    if (more.length || !next !== !done.length)
      throw Error(
        done.length
          ? `${r.name}: name one earlier room with rightOf, leftOf, below or above.`
          : `${r.name}: the first room needs no neighbour. The others follow it.`,
      );
    if (next) {
      const [side, id] = next,
        by = done.find((o) => o.id === id);
      if (!by)
        throw Error(
          `${r.name}: no room "${id}" above it in the list of rooms.`,
        );
      const size = horizontal(side) ? room.depth : room.width,
        v = positive(side)
          ? face(by, side) + inner
          : face(by, side) - inner - size,
        u = along(by, side)[0] + (r.shift ?? 0);
      [room.x, room.z] = horizontal(side) ? [u, v] : [v, u];
    }
    for (const o of done) {
      const x = Math.min(o.x + o.width, room.x + room.width);
      const z = Math.min(o.z + o.depth, room.z + room.depth);
      const [dx, dz] = [x - Math.max(o.x, room.x), z - Math.max(o.z, room.z)];
      if (dx > eps && dz > eps)
        throw Error(
          `${r.name} and ${o.name} overlap by ${metres(dx)} × ${metres(dz)}. Correct a size, change \`shift\` or put one next to another room.`,
        );
      if (Math.min(dx, dz) > -0.05 + eps && Math.max(dx, dz) > eps)
        throw Error(
          `Only ${metres(Math.max(0, -Math.min(dx, dz)))} between ${r.name} and ${o.name}. Leave room for a wall with \`shift\` or a size.`,
        );
    }
    done.push(room);
  }
  return done;
}
// Splits every side where the neighbour changes.
function walls(rooms: Placed[], outer: number) {
  const list: Wall[] = [];
  for (const r of rooms)
    for (const side of sides) {
      const [a, b] = along(r, side),
        at = face(r, side),
        sign = positive(side) ? 1 : -1;
      const shared = rooms
        .flatMap((o) => {
          const gap = sign * (face(o, opposite(side)) - at),
            [c, d] = along(o, side),
            from = Math.max(a, c),
            to = Math.min(b, d);
          return o !== r && gap > 0 && gap <= reachOfWall && to - from > eps
            ? [{ o, gap, from, to }]
            : [];
        })
        .sort((p, q) => p.from - q.from);
      const add = (from: number, to: number, thick: number, other?: Placed) => {
        if (to - from < eps) return;
        // The first of two rooms in the list owns their wall.
        if (other && rooms.indexOf(other) < rooms.indexOf(r)) return;
        list.push({
          across: horizontal(side),
          owner: r,
          side,
          other,
          from,
          to,
          ends: [from, to],
          v: sign > 0 ? [at, at + thick] : [at - thick, at],
          height: Math.max(r.height, other?.height ?? 0),
          openings: [],
        });
      };
      let u = a;
      shared.forEach(({ o, gap, from, to }, i) => {
        // The end of a wall between two neighbours is as thin as theirs.
        const thin = i > 0 && from - u <= reachOfWall;
        add(u, from, thin ? gap : outer);
        add(from, to, gap, o);
        u = to;
      });
      add(u, b, outer);
    }
  corners(rooms, list);
  return list;
}
// Lengthens the walls at the top and bottom of a room until corners close.
function corners(rooms: Placed[], list: Wall[]) {
  const filled = (x: number, z: number) =>
    list.some(({ across, from, to, v }) => {
      const [u, w] = across ? [x, z] : [z, x];
      return u > from && u < to && w > v[0] && w < v[1];
    }) ||
    rooms.some(
      (r) => x > r.x && x < r.x + r.width && z > r.z && z < r.z + r.depth,
    );
  const touching = (r: Placed, side: Side, u: number) =>
    list.find(
      (w) =>
        ((w.owner === r && w.side === side) ||
          (w.other === r && w.side === opposite(side))) &&
        w.ends.some((e) => Math.abs(e - u) < eps),
    )!;
  for (const r of rooms)
    for (const side of ["top", "bottom"] as const)
      for (const end of ["left", "right"] as const) {
        const [x, z] = [face(r, end), face(r, side)],
          wall = touching(r, side, x),
          beside = touching(r, end, z),
          sign = positive(end) ? 1 : -1;
        const deep = wall.v[1] - wall.v[0],
          down = positive(side) ? 1 : -1;
        let wide = beside.v[1] - beside.v[0];
        // Never into a room across the corner.
        for (const o of rooms) {
          const near = sign * (face(o, opposite(end)) - x),
            [c, d] = along(o, "left");
          if (near > 0 && near < wide && c < wall.v[1] && d > wall.v[0])
            wide = near;
        }
        const open = [0.02, 0.98].some((p) =>
          [0.02, 0.98].some(
            (q) => !filled(x + sign * wide * p, z + down * deep * q),
          ),
        );
        if (!open) continue;
        if (sign > 0) wall.to = Math.max(wall.to, x + wide);
        else wall.from = Math.min(wall.from, x - wide);
      }
}
const floor = (r: RoomSpec): Item => {
  const wet = r.furniture?.some((f) =>
      ["toilet", "shower", "bathtub"].includes(f.kind),
    ),
    plain = k.floor(r.width, r.depth);
  if ((r.floor ?? (wet ? "tiles" : "wood")) === "wood") return plain;
  const [{ size, offset }] = plain.parts,
    n = [size[0], size[2]].map((s) => Math.max(1, Math.round(s / 0.6)));
  // Single tiles with a joint, on a darker bed.
  const [w, d] = [size[0] / n[0], size[2] / n[1]];
  return {
    ...plain,
    parts: [
      {
        ...k.box([size[0], size[1] - 0.004, size[2]], "#8d8a83", [
          offset[0],
          offset[1] - 0.002,
          offset[2],
        ]),
        surface: "stone",
      },
      ...Array.from({ length: n[0] * n[1] }, (_, i) => ({
        ...k.box(
          [w - 0.004, 0.004, d - 0.004],
          "#b9b6ae",
          [
            offset[0] - size[0] / 2 + ((i % n[0]) + 0.5) * w,
            offset[1] + size[1] / 2 - 0.002,
            offset[2] - size[2] / 2 + (Math.floor(i / n[0]) + 0.5) * d,
          ],
          false,
        ),
        surface: "stone" as const,
      })),
    ],
  };
};
// A pane in a white frame instead of the flush leaf.
function glazed(door: Item): Item {
  const [leaf, ...rest] = door.parts,
    [w, h, t] = leaf.size,
    [x, y] = leaf.offset,
    b = 0.09;
  const bar = (size: V, at: V) => ({
    ...k.box(size, k.white, at),
    radius: 0.004,
  });
  return {
    ...door,
    parts: [
      {
        ...k.box([w - 2 * b, h - 2 * b, 0.012], "#dcebea", leaf.offset),
        surface: "glass",
      },
      ...[-1, 1].flatMap((s) => [
        bar([b, h, t], [x + (s * (w - b)) / 2, y, 0]),
        bar([w - 2 * b, b, t], [x, y + (s * (h - b)) / 2, 0]),
      ]),
      ...rest,
    ],
  };
}
export function home(spec: HomeSpec): Project {
  const { innerWall = 0.12, outerWall = 0.3 } = spec;
  if (!spec.rooms.length) throw Error("A home needs at least one room.");
  for (const [name, t] of Object.entries({ innerWall, outerWall }))
    if (!(t >= 0.05 && t <= reachOfWall))
      throw Error(`${name} is ${t}. Use 0.05 to ${reachOfWall} metres.`);
  const placed = place(spec, innerWall),
    list = walls(placed, outerWall);
  for (const span of spec.spans ?? [])
    for (const [key, at, name] of [
      ["width", "x", "wide"],
      ["depth", "z", "deep"],
    ] as const) {
      const want = span[key];
      if (want === undefined) continue;
      const some = span.rooms.map((id) => {
        const room = placed.find((r) => r.id === id);
        if (!room) throw Error(`spans: no room "${id}".`);
        return room;
      });
      const got =
        Math.max(...some.map((r) => r[at] + r[key])) -
        Math.min(...some.map((r) => r[at]));
      if (Math.abs(got - want) > 0.02)
        throw Error(
          `${some.map((r) => r.name).join(" and ")} together are ${metres(got)} ${name}, but ${metres(want)} was measured. Measure again which one is off.`,
        );
    }
  const built = new Map(
    placed.map((r) => {
      const ceiling = k.ceiling(r.width + 0.1, r.depth + 0.1, r.height);
      ceiling.p = [r.width / 2, ceiling.p[1], r.depth / 2];
      const room: Room = {
        id: r.id,
        name: r.name,
        origin: "Top left finished floor corner on the plan",
        measures: (["width", "depth", "height"] as const).map((id) => {
          const confirmed = !!r.measured?.includes(id);
          return {
            id,
            value: r[id],
            source: confirmed ? "manual" : "assumption",
            confirmed,
            uncertainty: confirmed ? 0.01 : 0.1,
          };
        }),
        ports: [],
        items: [
          floor(r),
          ceiling,
          k.fixture(
            [r.width / 2, r.height - 0.19, r.depth / 2],
            Math.min(15, Math.max(5, r.width * r.depth * 0.8)),
          ),
        ],
        links: [],
        references: [],
        unknowns: confirmedAll(r) ? [] : ["Rough sizes"],
      };
      return [r, room];
    }),
  );
  const unique = (room: Room, id: string) => {
    const used = [...room.items, ...room.ports].map((x) => x.id);
    for (let n = 1; ; n++) {
      const next = n > 1 ? `${id}-${n}` : id;
      if (!used.includes(next)) return next;
    }
  };
  // Adds to a room at a home position.
  const put = (r: Placed, thing: Item, id: string, [x, y, z]: V) => {
    const room = built.get(r)!;
    room.items.push({
      ...thing,
      id: unique(room, id),
      p: [x - r.x, y, z - r.z],
    });
  };
  const handles = new Map<Placed, V>();
  const point = (w: Wall, u: number, v: number, y = 0): V =>
    w.across ? [u, y, v] : [v, y, u];
  // Cuts an opening into the piece of wall it fits.
  function cut(
    r: Placed,
    what: string,
    options: Wall[],
    width: number,
    at: number | undefined,
    top: number,
    sill = 0,
  ) {
    const [{ owner, other, side: named }] = options,
      side = owner === r ? named : opposite(named),
      start = along(r, side)[0],
      high = Math.min(owner.height, other?.height ?? Infinity);
    if (!(width >= 0.3))
      throw Error(`${r.name}: ${what} is ${width} m wide. Use 0.3 or more.`);
    const longest = options.reduce((a, b) =>
      b.ends[1] - b.ends[0] > a.ends[1] - a.ends[0] ? b : a,
    );
    const from =
        at === undefined
          ? (longest.ends[0] + longest.ends[1] - width) / 2
          : start + at,
      to = from + width;
    const wall = options.find(
      (w) => from >= w.ends[0] - eps && to <= w.ends[1] + eps,
    );
    if (!wall)
      throw Error(
        `${r.name}: ${what} from ${metres(from - start)} to ${metres(to - start)} does not fit. The ${side} wall is free from ${options.map((w) => `${metres(w.ends[0] - start)} to ${metres(w.ends[1] - start)}`).join(" and from ")}. Change \`at\` or \`width\`.`,
      );
    if (top > high + eps || top <= sill)
      throw Error(
        `${r.name}: ${what} ends ${metres(top)} above the floor, the room is ${metres(high)} high. Change its height${sill ? " or sill" : ""}.`,
      );
    if (wall.openings.some((o) => o.from < to - eps && o.to > from + eps))
      throw Error(
        `${r.name}: ${what} covers another door or window in the ${side} wall. Set \`at\` for both. List a door in one room only.`,
      );
    wall.openings.push({ from, to, top, sill });
    return { wall, side, from, to, middle: (from + to) / 2 };
  }
  for (const r of placed) {
    const room = built.get(r)!;
    const outside = (side: Side, what: string) => {
      const free = list.filter(
        (w) => w.owner === r && w.side === side && !w.other,
      );
      if (!free.length)
        throw Error(
          `${r.name}: ${what} is on the ${side} wall, which has a room behind it. Choose an outer wall.`,
        );
      return free;
    };
    for (const entry of r.doors ?? []) {
      const d = typeof entry === "string" ? { to: entry } : entry,
        { width = 0.885, open, glass, hinge = "start" } = d,
        outer = sides.includes(d.to as Side),
        other = placed.find((o) => o.id === d.to),
        what = `the door to "${d.to}"`;
      const options = outer
        ? outside(d.to as Side, "the door")
        : list.filter(
            (w) =>
              (w.owner === r && w.other === other) ||
              (w.owner === other && w.other === r),
          );
      if ((!outer && !other) || !options.length)
        throw Error(
          `${r.name}: ${what} leads nowhere. ${other ? "The two rooms share no wall" : "There is no such room"}. Name a neighbour or an outer wall: ${sides.join(", ")}.`,
        );
      const top =
        d.height ?? Math.min(2.005, r.height, other?.height ?? Infinity);
      const { wall, side, from, to, middle } = cut(
        r,
        what,
        options,
        width,
        d.at,
        top,
      );
      const { owner } = wall,
        guest = owner === r ? other : r,
        t = wall.v[1] - wall.v[0],
        v = (wall.v[0] + wall.v[1]) / 2,
        far = guest?.id ?? d.to,
        turn = wall.across ? 0 : -Math.PI / 2;
      const port = (
        host: Placed,
        id: string,
        yaw: number,
        extra: Partial<Port>,
      ): Port => {
        const [x, , z] = point(wall, middle, v);
        return {
          id: unique(built.get(host)!, "to-" + id),
          type: "door",
          p: [x - host.x, 0, z - host.z],
          yaw,
          width,
          height: top,
          depth: t,
          sill: 0,
          owner: false,
          ...extra,
        };
      };
      const out = inward[wall.side] + Math.PI;
      let joined: string | undefined;
      if (guest) {
        const near = port(guest, owner.id, out + Math.PI, {});
        built.get(guest)!.ports.push(near);
        joined = `${guest.id}/${near.id}`;
      }
      built
        .get(owner)!
        .ports.push(port(owner, far, out, { owner: true, to: joined }));
      if (outer)
        put(
          owner,
          k.item(
            "",
            "Threshold",
            [0, 0, 0],
            [k.box(wall.across ? [width, 0.16, t] : [t, 0.16, width], k.oak)],
          ),
          "threshold-" + far,
          point(wall, middle, v, -0.08),
        );
      // Switches go next to the handle.
      for (const host of guest ? [owner, guest] : [owner]) {
        const near = host === r ? side : opposite(side);
        if (!handles.has(host))
          handles.set(
            host,
            point(wall, hinge === "start" ? to : from, face(host, near)),
          );
      }
      if (open) continue;
      put(
        owner,
        k.item(
          "",
          "Door frame",
          [0, 0, 0],
          k.frame(width, top, t + 0.03),
          "Architecture",
          turn,
        ),
        "frame-" + far,
        point(wall, middle, v),
      );
      // The leaf lies at the face it opens to, so the jamb never blocks it.
      const leaf = width - 0.1,
        first = hinge === "start",
        into = inward[side],
        yaw = turn + (first ? 0 : Math.PI);
      const swing = Math.cos(into - yaw) > 0 ? -1 : 1;
      put(
        owner,
        (glass ? glazed : (plain: Item) => plain)(
          k.door([0, 0, 0], yaw, leaf, top - 0.05, (swing * Math.PI) / 2),
        ),
        "door-" + far,
        point(
          wall,
          first ? from + 0.05 : to - 0.05,
          face(r, side) + (positive(side) ? 0.01 : -0.01),
        ),
      );
    }
    for (const entry of r.windows ?? []) {
      const w = typeof entry === "string" ? { wall: entry } : entry,
        { width = 1.4, height = 1.3, sill = 0.9 } = w;
      const { side, middle, wall } = cut(
        r,
        "the window",
        outside(w.wall, "a window"),
        width,
        w.at,
        sill + height,
        sill,
      );
      put(
        r,
        {
          ...k.item(
            "",
            "Window",
            [0, 0, 0],
            k.windowParts(width, height),
            "Architecture",
            inward[side],
          ),
          cut: outward(side),
        },
        "window-" + side,
        point(
          wall,
          middle,
          face(r, side) + (positive(side) ? 0.08 : -0.08),
          sill,
        ),
      );
    }
    for (const f of r.furniture ?? []) {
      const thing = furniture(f.kind, unique(room, f.id ?? f.kind), [0, 0, 0]);
      if ("wall" in f) {
        const extent = (axis: 0 | 2) =>
          thing.parts.flatMap(({ size, offset }) =>
            [-1, 1].map((s) => offset[axis] + (s * size[axis]) / 2),
          );
        const wide = 2 * Math.max(...extent(0)),
          back = -Math.min(...extent(2)),
          [a, b] = along(r, f.wall),
          u = f.at === undefined ? (b - a) / 2 : f.at + wide / 2;
        const v = positive(f.wall)
          ? (horizontal(f.wall) ? r.depth : r.width) - back
          : back;
        thing.p = horizontal(f.wall) ? [u, 0, v] : [v, 0, u];
        thing.yaw = inward[f.wall];
      } else {
        thing.p = [f.x, 0, f.z];
        thing.yaw = ((f.turn ?? 0) * Math.PI) / 180;
      }
      room.items.push(thing);
    }
  }
  for (const w of list) {
    const { across, owner, other, side, from, to, v, height } = w,
      t = v[1] - v[0],
      middle = (v[0] + v[1]) / 2;
    const parts = k.wallRun(
      to - from,
      height,
      t,
      w.openings
        .sort((a, b) => a.from - b.from)
        .map((o) => ({
          ...o,
          from: Math.max(0, o.from - from),
          to: Math.min(to, o.to) - from,
        })),
    );
    put(
      owner,
      {
        ...k.item(
          "",
          "Wall",
          [0, 0, 0],
          parts,
          "Architecture",
          across ? 0 : -Math.PI / 2,
        ),
        cut: other ? undefined : outward(side),
      },
      "wall-" + (other?.id ?? side),
      point(w, from, middle),
    );
    if (!other) continue;
    const [a, b] = w.ends;
    put(
      owner,
      k.item(
        "",
        "Threshold",
        [0, 0, 0],
        [k.box(across ? [b - a, 0.16, t] : [t, 0.16, b - a], k.oak)],
      ),
      "threshold-" + other.id,
      point(w, (a + b) / 2, middle, -0.08),
    );
  }
  for (const r of placed) {
    const room = built.get(r)!;
    addSwitch(r, room, list, handles.get(r));
    room.items.push(...(r.items ?? []));
  }
  const bounds = (key: "x" | "z", size: "width" | "depth") =>
    (Math.min(...placed.map((r) => r[key])) +
      Math.max(...placed.map((r) => r[key] + r[size]))) /
    2;
  const [first] = placed;
  return {
    title: spec.title,
    badge: spec.badge ?? "PRIVATE",
    storage: spec.storage,
    rooms: [...built.values()] as Project["rooms"],
    start: { x: first.width / 2, z: first.depth / 2, yaw: 0 },
    focus: { x: bounds("x", "width"), z: bounds("z", "depth") },
  };
}
const outward = (s: Side): V =>
  horizontal(s) ? [0, 0, positive(s) ? 1 : -1] : [positive(s) ? 1 : -1, 0, 0];
const confirmedAll = (r: Placed) =>
  (["width", "depth", "height"] as const).every((m) => r.measured?.includes(m));
// On the free spot of the walls closest to the handle of the first door.
function addSwitch(r: Placed, room: Room, list: Wall[], handle?: V) {
  if (!handle) return;
  const mine = list.filter((w) => w.owner === r || w.other === r);
  let best: { p: V; yaw: number; far: number } | undefined;
  for (const side of sides) {
    const [a, b] = along(r, side),
      inner = face(r, side);
    const holes = mine
      .filter((w) => (w.owner === r ? w.side : opposite(w.side)) === side)
      .flatMap((w) => w.openings);
    for (let u = a + 0.1; u < b - 0.1 + eps; u += 0.05) {
      if (holes.some((o) => u > o.from - 0.145 && u < o.to + 0.145)) continue;
      const [x, z] = horizontal(side) ? [u, inner] : [inner, u];
      const p: V = [x - r.x, 1.05, z - r.z],
        far = Math.hypot(x - handle[0], z - handle[2]);
      if (!best || far < best.far - eps) best = { p, yaw: inward[side], far };
    }
  }
  if (!best) return;
  room.items.push(k.electrical(best.p, best.yaw, true));
  room.links.push({ kind: "power", from: "switch", to: "lamp" });
}
