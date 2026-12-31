import { audit, describe } from "./audit.ts";
import {
  canEdit,
  transform,
  type Item,
  type Part,
  type Pose,
  type Room,
  type V,
} from "./model.ts";
import { distance, footprint, type Outline } from "./outline.ts";
type Placed = { room: Room; pose: Pose };
type Piece = {
  room: number;
  item: Item;
  part: Part;
  // On the ground.
  outline: Outline;
};
// Checks a home on a fine grid seen from above. Gaps below 5 mm pass.
const cell = 0.02,
  slack = 0.0025;
const size = (n: number) => n.toFixed(2) + " m";
export function inspect(list: Placed[]): string[] {
  const found: string[] = [];
  const cut = (height: number, only: (i: Item, b: Part) => boolean) =>
    list.flatMap(({ room, pose }, r) =>
      room.items.flatMap((item) =>
        item.parts.flatMap((part): Piece[] => {
          if (part.tilt || part.turn || !only(item, part)) return [];
          if (part.shape && !["prism", "slab"].includes(part.shape)) return [];
          const outline = footprint(pose, item, part, height);
          return outline.length ? [{ room: r, item, part, outline }] : [];
        }),
      ),
    );
  const fixed = (i: Item) => !canEdit(i);
  const upright = (i: Item, b: Part) =>
    i.layer === "Architecture" && b.solid && !i.action;
  // Room floors, then everything at floor level.
  const top = (i: Item, b: Part) => i.p[1] + b.offset[1] + b.size[1] / 2;
  const level = list.flatMap(({ room, pose }, r) =>
    room.items
      .filter((i) => i.layer === "Architecture")
      .flatMap((item) =>
        item.parts
          .filter((b) => !b.tilt && !b.turn && Math.abs(top(item, b)) < 0.06)
          .map((part) => ({
            room: r,
            item,
            part,
            outline: footprint(pose, item, part),
          })),
      ),
  );
  const floors = level.filter((p) => /^floor/.test(p.item.id)),
    low = cut(0.1, fixed),
    walls = cut(1, upright),
    furniture = cut(
      0.1,
      (i, b) => canEdit(i) && i.layer === "Furniture" && b.solid,
    );
  if (!floors.length) return ['No room has an item called "floor".'];
  // A spot as the reader of the model finds it.
  const at = (x: number, z: number, r = nearest(x, z)) => {
    const { room, pose } = list[r];
    const [u, , v] = transform({ p: [0, 0, 0], yaw: -pose.yaw }, [
      x - pose.p[0],
      0,
      z - pose.p[2],
    ]);
    return `${room.name} (${room.id}) at x ${u.toFixed(2)}, z ${v.toFixed(2)}`;
  };
  const nearest = (x: number, z: number) =>
    floors.reduce((a, b) =>
      distance(b.outline, x, z) < distance(a.outline, x, z) ? b : a,
    ).room;
  const points = [...level, ...low].flatMap((p) => p.outline),
    [x0, z0] = [0, 1].map((k) => Math.min(...points.map((p) => p[k])) - 0.1),
    [x1, z1] = [0, 1].map((k) => Math.max(...points.map((p) => p[k])) + 0.1),
    wide = Math.ceil((x1 - x0) / cell),
    deep = Math.ceil((z1 - z0) / cell);
  if (wide * deep > 4e7) return ["The home is wider than 100 m. Use metres."];
  const centre = (c: number) => [
    x0 + ((c % wide) + 0.5) * cell,
    z0 + (Math.floor(c / wide) + 0.5) * cell,
  ];
  function cells(outline: Outline) {
    const out: number[] = [];
    const [a, b, c, d] = [
      Math.min(...outline.map((p) => p[0])) - x0,
      Math.min(...outline.map((p) => p[1])) - z0,
      Math.max(...outline.map((p) => p[0])) - x0,
      Math.max(...outline.map((p) => p[1])) - z0,
    ].map((v) => v / cell - 0.5);
    for (
      let j = Math.max(0, Math.floor(b));
      j <= Math.min(deep - 1, Math.ceil(d));
      j++
    )
      for (
        let i = Math.max(0, Math.floor(a));
        i <= Math.min(wide - 1, Math.ceil(c));
        i++
      ) {
        const n = j * wide + i,
          [x, z] = centre(n);
        if (distance(outline, x, z) < slack) out.push(n);
      }
    return out;
  }
  const around = (c: number, corners = false) =>
    [
      -wide,
      -1,
      1,
      wide,
      ...(corners ? [-wide - 1, 1 - wide, wide - 1, wide + 1] : []),
    ]
      .map((d) => c + d)
      .filter((n) => n >= 0 && n < wide * deep);
  // Connected groups with their extent.
  function groups(marked: Iterable<number>) {
    const open = new Set(marked),
      out: { x: number; z: number; w: number; d: number; list: number[] }[] =
        [];
    for (const first of open) {
      open.delete(first);
      const list = [first];
      for (const c of list)
        for (const n of around(c, true)) if (open.delete(n)) list.push(n);
      let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const n of list) {
        const [x, z] = centre(n);
        a = Math.min(a, x);
        b = Math.min(b, z);
        c = Math.max(c, x);
        d = Math.max(d, z);
      }
      out.push({
        x: (a + c) / 2,
        z: (b + d) / 2,
        w: c - a + cell,
        d: d - b + cell,
        list,
      });
    }
    return out;
  }
  const kind = { empty: 0, wall: 1, floor: 2, outside: 3 };
  const grid = new Uint8Array(wide * deep),
    owner = new Int16Array(wide * deep).fill(-1),
    solid = new Uint8Array(wide * deep);
  for (const p of low) for (const c of cells(p.outline)) grid[c] = kind.wall;
  for (const p of walls) for (const c of cells(p.outline)) solid[c] = 1;
  for (const p of level) for (const c of cells(p.outline)) grid[c] = kind.floor;
  // Overlapping rooms.
  const twice = new Map<string, Set<number>>();
  for (const p of floors)
    for (const c of cells(p.outline)) {
      const other = owner[c];
      if (other >= 0 && other !== p.room) {
        const key = [other, p.room].join();
        if (!twice.has(key)) twice.set(key, new Set());
        twice.get(key)!.add(c);
      } else owner[c] = p.room;
    }
  for (const [key, shared] of twice) {
    const [a, b] = key.split(",").map((r) => list[Number(r)].room);
    for (const g of groups(shared))
      if (Math.min(g.w, g.d) > 0.03)
        found.push(
          `Rooms overlap: ${a.name} and ${b.name} share ${size(g.w)} × ${size(g.d)} around ${at(g.x, g.z)}. Correct a size or move the opening that joins them.`,
        );
  }
  // Everything the outdoors reaches without crossing a wall or a floor.
  const reached = [0];
  grid[0] = kind.outside;
  for (const c of reached)
    for (const n of around(c))
      if (grid[n] === kind.empty) {
        grid[n] = kind.outside;
        reached.push(n);
      }
  const leaks: number[] = [],
    holes: number[] = [];
  for (let c = 0; c < grid.length; c++) {
    if (grid[c] === kind.empty) holes.push(c);
    if (owner[c] >= 0 && around(c, true).some((n) => grid[n] === kind.outside))
      leaks.push(c);
  }
  for (const g of groups(leaks))
    found.push(
      Math.max(g.w, g.d) < 0.07
        ? `Gap at a wall corner: ${at(g.x, g.z)}. Lengthen one of the two walls by the thickness of the other.`
        : `Missing wall: ${at(g.x, g.z)} is open to the outside over ${size(Math.max(g.w, g.d))}. Add a wall there, or move or lengthen the one meant for it.`,
    );
  for (const g of groups(holes))
    if (
      g.list.length * cell * cell > 0.002 &&
      g.list.some((c) => around(c).some((n) => grid[n] === kind.floor))
    )
      found.push(
        `Gap in the floor: ${size(g.w)} × ${size(g.d)} near ${at(g.x, g.z)}. Put a floor strip (threshold) under the shared wall.`,
      );
  const thickness = ({ parts }: Item) =>
    Math.min(
      ...([0, 2] as const).map(
        (k) =>
          Math.max(...parts.map((b) => b.offset[k] + b.size[k] / 2)) -
          Math.min(...parts.map((b) => b.offset[k] - b.size[k] / 2)),
      ),
    );
  // Around a corner a wall ends as far out as the other one is thick.
  const thickest = Math.min(
    0.4,
    Math.max(...walls.map((p) => thickness(p.item))),
  );
  // Walls beyond the home or in a neighbouring room.
  const stray = new Map<Item, { p: Piece; far: number; spot: number[] }>();
  for (const p of walls) {
    if (p.part.size[1] < 1) continue;
    p.outline.forEach(([ax, az], i) => {
      const [bx, bz] = p.outline[(i + 1) % p.outline.length];
      for (let k = 0; k < 1; k += 0.05) {
        const spot = [ax + (bx - ax) * k, az + (bz - az) * k],
          far = Math.min(
            ...floors.map((f) => distance(f.outline, spot[0], spot[1])),
          );
        if (far > 1.5 * thickest + 0.03 && far > (stray.get(p.item)?.far ?? 0))
          stray.set(p.item, { p, far, spot });
      }
    });
  }
  const id = (p: { room: number; item: Item }) =>
    `${p.item.name} ${list[p.room].room.id}/${p.item.id}`;
  for (const { p, far, spot } of stray.values())
    found.push(
      `Wall outside the home: ${id(p)} ends ${size(far)} away from every floor, near ${at(spot[0], spot[1])}. Check its start, direction and length.`,
    );
  // A floor may run under the wall at its end. With floor on both sides the
  // wall crosses the room.
  const open = (c: number, r: number) => owner[c] === r && !solid[c];
  for (const { room: r, item } of new Map(
    walls.filter((p) => p.part.size[1] > 1).map((p) => [p.item, p]),
  ).values()) {
    const over = walls
      .filter((p) => p.item === item)
      .flatMap((p) => cells(p.outline))
      .filter((c) => {
        const beyond = Math.ceil(thickness(item) / cell) + 1;
        return (
          owner[c] >= 0 &&
          owner[c] !== r &&
          [1, wide].some(
            (d) =>
              open(c - d * beyond, owner[c]) && open(c + d * beyond, owner[c]),
          )
        );
      });
    for (const g of groups(over))
      if (Math.max(g.w, g.d) > 0.1)
        found.push(
          `Wall in another room: ${id({ room: r, item })} crosses ${at(g.x, g.z)}. Correct its position or the size of a room.`,
        );
  }
  // Openings and leaves need a wall on both sides and none in the middle.
  const hit = (x: number, z: number) =>
    walls.some((w) => distance(w.outline, x, z) < slack);
  function opening(
    what: string,
    r: number,
    pose: Pose,
    half: number,
    deep: number,
  ) {
    const world = (u: number, v: number) => {
      const [x, , z] = transform(list[r].pose, transform(pose, [u, 0, v]));
      return [x, z] as const;
    };
    const spot = world(0, 0),
      across = [-1, -0.5, 0, 0.5, 1].map((k) => k * deep);
    const held = [-1, 1].filter((s) =>
      [0.06, 0.1, 0.15].some((past) =>
        across.some((v) => hit(...world(s * (half + past), v))),
      ),
    ).length;
    if (across.some((v) => hit(...world(0, v))))
      found.push(
        `Closed opening: ${what} has solid wall behind it, ${at(...spot, r)}. Cut an opening of the same position and width into that wall.`,
      );
    else if (held < 2)
      found.push(
        `Door without a wall: ${what} stands free on ${held ? "one side" : "both sides"}, ${at(...spot, r)}. Move the wall or the opening so that they meet.`,
      );
  }
  list.forEach(({ room }, r) => {
    const doors = room.ports.filter((p) => p.owner && p.type === "door");
    for (const p of doors) {
      opening(`opening ${room.id}/${p.id}`, r, p, p.width / 2, p.depth / 2);
      // Half a metre on both sides stays clear.
      const zone = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => {
        const [x, , z] = transform(
          list[r].pose,
          transform(p, [a * (p.width / 2 - 0.05), 0, b * (p.depth / 2 + 0.5)]),
        );
        return [x, z];
      });
      const way = new Set(cells(zone));
      const seen = new Set<Item>();
      for (const f of furniture) {
        if (seen.has(f.item)) continue;
        const blocked = groups(cells(f.outline).filter((c) => way.has(c)));
        if (!blocked.some((g) => Math.min(g.w, g.d) > 0.05)) continue;
        seen.add(f.item);
        found.push(
          `Blocked door: ${id(f)} stands in front of ${room.id}/${p.id}. Move it, or the door.`,
        );
      }
    }
    for (const item of room.items) {
      if (item.action !== "door" || item.layer !== "Architecture") continue;
      const [leaf] = item.parts,
        long = leaf.size[0] >= leaf.size[2];
      const pose = {
        p: transform(item, [leaf.offset[0], 0, leaf.offset[2]]) as V,
        yaw: item.yaw + (long ? 0 : Math.PI / 2),
      };
      if (
        doors.some(
          (p) => Math.hypot(p.p[0] - pose.p[0], p.p[2] - pose.p[2]) < 0.5,
        )
      )
        continue;
      opening(
        `${room.id}/${item.id}`,
        r,
        pose,
        Math.max(leaf.size[0], leaf.size[2]) / 2 + 0.05,
        0.16,
      );
    }
  });
  // Furniture in walls or outside.
  const seen = new Set<Item>();
  for (const f of furniture) {
    if (seen.has(f.item)) continue;
    const all = cells(f.outline),
      wrong = groups(
        all.filter((c) => solid[c] || grid[c] !== kind.floor),
      ).find((g) => Math.min(g.w, g.d) > 0.05);
    if (!wrong) continue;
    seen.add(f.item);
    found.push(
      `Furniture in a wall or outside: ${id(f)}, by ${size(Math.min(wrong.w, wrong.d))}, ${at(wrong.x, wrong.z, f.room)}. Move it into the room.`,
    );
  }
  return [...found, ...audit(list).map(describe)];
}
