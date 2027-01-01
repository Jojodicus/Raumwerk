export type V = [number, number, number];
export const layers = [
  "Architecture",
  "Furniture",
  "Electrical",
  "Plumbing",
  "Heating",
  "Lighting",
  "Decoration",
  "Infrastructure",
  "References",
  "Debug",
] as const;
export type Layer = (typeof layers)[number];
// What a look at the bare rooms or at the connections leaves out, and what it
// points out. Sanitary ware belongs to the furnishing.
export const looks = {
  everything: { hide: [], mark: [] },
  empty: {
    hide: ["Furniture", "Decoration", "Lighting", "Plumbing"],
    mark: [],
  },
  installations: {
    hide: ["Furniture", "Decoration"],
    mark: ["Electrical", "Heating", "Infrastructure"],
  },
} satisfies Record<string, { hide: Layer[]; mark: Layer[] }>;
export type Look = keyof typeof looks;
export type Measure = {
  id: string;
  value: number;
  source: "manual" | "drawing" | "scan" | "photo" | "assumption" | "derived";
  confirmed: boolean;
  uncertainty: number;
  tolerance?: number;
  file?: string;
  notes?: string;
  sum?: string[];
};
export function residual(m: Measure, list: Measure[]) {
  return (
    m.value -
    (m.sum ?? [m.id]).reduce(
      (s, id) => s + list.find((x) => x.id === id)!.value,
      0,
    )
  );
}
export type Pose = { p: V; yaw: number };
export type Port = Pose & {
  id: string;
  width: number;
  height: number;
  depth: number;
  sill: number;
  type: "door" | "window";
  owner: boolean;
  // Joins this opening to "room/port". One side names the other.
  to?: string;
};
export function transform({ p, yaw }: Pose, [x, y, z]: V): V {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [p[0] + x * c + z * s, p[1] + y, p[2] + z * c - x * s];
}
export function align(a: Port, b: Port): Pose {
  if (
    a.owner === b.owner ||
    a.type !== b.type ||
    (["width", "height", "depth"] as const).some(
      (k) => Math.abs(a[k] - b[k]) > 0.001,
    )
  )
    throw Error(
      `Openings ${a.id} and ${b.id} do not match. Give both the same type, width, height and depth, and owner: true to only one.`,
    );
  const yaw = a.yaw + Math.PI - b.yaw;
  return { yaw, p: transform({ p: a.p, yaw }, [-b.p[0], -b.p[1], -b.p[2]]) };
}
export type Part = {
  size: V;
  offset: V;
  color: string;
  solid: boolean;
  round?: boolean;
  tilt?: number;
  surface?:
    | "veneer"
    | "wood"
    | "stone"
    | "plaster"
    | "fabric"
    | "ceramic"
    | "metal"
    | "glass"
    | "mirror"
    | "glow"
    | "sky"
    | "rug"
    | "roof";
  // A prism extrudes the outline along local Z, a slab along Y. Its points are
  // XY or XZ relative to the offset. Solid ones must be convex.
  shape?: "leaf" | "drape" | "pot" | "pillow" | "tube" | "prism" | "slab";
  outline?: [number, number][];
  // Visual only. Rounded box edges, bottom to top cylinder width ratio, tube
  // points relative to the item and an XYZ rotation for non-solid parts.
  radius?: number;
  taper?: number;
  path?: V[];
  turn?: V;
  // Turns the whole part upright, after everything else.
  spin?: number;
};
// What a piece is in a shop. The price is in euros for one piece, as seen on a
// day such as 2026-12-31.
export type Product = {
  name?: string;
  url?: string;
  price?: number;
  seen?: string;
};
export type Item = Pose & {
  id: string;
  name: string;
  layer: Layer;
  parts: Part[];
  action?: "door" | "drawer" | "switch" | "extend";
  // Room-local controller for parts and seats of an extending table.
  extension?: {
    table: string;
    shift?: V;
    guest?: boolean;
    lift?: number;
    beforeLift?: boolean;
  };
  initiallyExtended?: boolean;
  // A spare chair can have its own placement away from a closed table.
  storedFor?: string;
  // Rigid connection to another furnishing in this room.
  parent?: string;
  limit?: number;
  // The leaf passes through its frame and opens to either side.
  swing?: "both";
  light?: number;
  // Window light entering along local +Z from a local point.
  daylight?: { p: V; power: number };
  cut?: V;
  editable?: boolean;
  fixedReason?: string;
  product?: Product;
  // Products of the pieces a copy is made of, such as the chairs of a table.
  included?: { name: string; product: Product }[];
};
const furnishing = (i: Item) =>
  i.layer === "Furniture" || i.layer === "Decoration" || i.layer === "Lighting";
export function canEdit(i: Item) {
  return (
    !i.parent &&
    !(i.extension && i.action === "extend") &&
    !i.fixedReason &&
    (i.editable ?? furnishing(i))
  );
}
// Carry a closed or moving component through its owner's layout transform.
export function attachedPose(
  local: Pose,
  base: Pose,
  placed: Pose,
  scale: V = [1, 1, 1],
): Pose {
  const delta = local.p.map((n, k) => n - base.p[k]) as V;
  const relative = transform({ p: [0, 0, 0], yaw: -base.yaw }, delta);
  return {
    p: transform(placed, relative.map((n, k) => n * scale[k]) as V),
    yaw: local.yaw + placed.yaw - base.yaw,
  };
}
// The same piece once more, as one object with everything attached to it.
export function duplicate(room: Room, source: Item, id: string, p: V): Item {
  const attached = room.items.filter(
    (i) =>
      (i.parent === source.id || i.extension?.table === source.id) &&
      !i.extension?.guest &&
      !i.light,
  );
  const parts = [source, ...attached].flatMap((i) => {
    if (i === source) return i.parts;
    const at = motion(i, 0),
      yaw = at.yaw - source.yaw,
      move = (v: V): V => {
        const [x, y, z] = transform({ p: at.p, yaw: at.yaw }, v);
        return transform({ p: [0, 0, 0], yaw: -source.yaw }, [
          x - source.p[0],
          y - source.p[1],
          z - source.p[2],
        ]);
      };
    return i.parts.map((b) => ({
      ...b,
      offset: move(b.offset),
      ...(b.path && { path: b.path.map(move) }),
      ...(yaw && { spin: yaw + (b.spin ?? 0) }),
    }));
  });
  const included = attached.flatMap(({ name, product }) =>
    product ? [{ name, product }] : [],
  );
  return {
    id,
    name: source.name,
    layer: source.layer,
    p,
    yaw: source.yaw,
    parts,
    editable: true,
    ...(source.product && { product: source.product }),
    ...(included.length && { included }),
  };
}
export type Link = {
  kind: "power" | "ethernet" | "fiber" | "heating" | "water" | "drain";
  from: string;
  to: string;
};
export type Room = {
  id: string;
  name: string;
  origin: string;
  measures: Measure[];
  ports: Port[];
  items: Item[];
  links: Link[];
  references: string[];
  unknowns: string[];
};
export type Project = {
  // Offer a revised model as a separate layout for a matching handoff.
  noteReviews?: Record<string, { addressed: boolean; summary: string }>;
  title: string;
  badge: string;
  // Browser storage key. Every project needs its own.
  storage: string;
  // The first room sits at the origin. Others join through Port.to. Without
  // any, a second room joins through ports[0].
  rooms: [Room, ...Room[]];
  // Walking start. Yaw zero looks along -Z.
  start: { x: number; z: number; yaw: number; pitch?: number };
  // Overview centre on the floor plane.
  focus: { x: number; z: number };
};
// Corner points of a prism or slab around its offset.
export function corners(b: Part): V[] {
  const prism = b.shape === "prism",
    half = b.size[prism ? 2 : 1] / 2;
  return (b.outline ?? []).flatMap(([u, v]): V[] =>
    [-half, half].map((d): V => (prism ? [u, v, d] : [u, d, v])),
  );
}
function convex(o: [number, number][]) {
  const turns = o.map(([x, y], i) => {
    const [a, b] = o[(i + 1) % o.length],
      [c, d] = o[(i + 2) % o.length];
    return (a - x) * (d - b) - (b - y) * (c - a);
  });
  return turns.every((t) => t > -1e-9) || turns.every((t) => t < 1e-9);
}
export function motion(item: Item, t: number): Pose {
  if (item.extension) {
    const { shift = [0, 0, 0], lift = 0 } = item.extension;
    const slide = Math.min(
      1,
      Math.max(0, t) * (lift || item.extension.beforeLift ? 1.25 : 1),
    );
    const p = transform(item, [
      shift[0] * slide,
      shift[1] * slide + lift * Math.max(0, Math.min(1, 5 * t - 4)),
      shift[2] * slide,
    ]);
    return { p, yaw: item.yaw };
  }
  const travel =
    (item.limit ?? 0) *
    Math.min(1, Math.max(item.swing === "both" ? -1 : 0, t));
  return {
    p: item.action === "drawer" ? transform(item, [0, 0, travel]) : item.p,
    yaw: item.yaw + (item.action === "door" ? travel : 0),
  };
}
// Whether the positive swing moves the leaf towards a point in item space.
export function swingsTowards(item: Item, [x, , z]: V) {
  const [cx, , cz] = item.parts[0].offset;
  return x * cz - z * cx > 0;
}
export function validate(r: Room) {
  const ids = [...r.items, ...r.ports, ...r.measures].map((x) => x.id);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (twice.length)
    throw Error(
      `Duplicate ID in ${r.id}: ${[...new Set(twice)].join(", ")}. Items, openings and measures of a room each need their own.`,
    );
  for (const p of r.ports)
    if (
      ![p.width, p.height, p.depth].every((n) => Number.isFinite(n) && n > 0) ||
      p.p[1] !== p.sill
    )
      throw Error(
        `Invalid opening ${r.id}/${p.id}. Sizes must be positive and the height of p equal to sill.`,
      );
  for (const m of r.measures)
    if (
      !Number.isFinite(m.value) ||
      m.uncertainty < 0 ||
      Math.abs(residual(m, r.measures)) > (m.tolerance ?? 0.001)
    )
      throw Error("Conflict " + m.id + " " + residual(m, r.measures));
  for (const i of r.items)
    for (const b of i.parts)
      if (
        !b.size.every((n) => n > 0 && Number.isFinite(n)) ||
        (b.solid && b.turn) ||
        (b.shape === "tube" && (b.path?.length ?? 0) < 2) ||
        ((b.shape === "prism" || b.shape === "slab") &&
          ((b.outline?.length ?? 0) < 3 || (b.solid && !convex(b.outline!))))
      )
        throw Error(
          `Invalid part in ${r.id}/${i.id}. Sizes must be positive, solid outlines convex and solid parts without turn.`,
        );
  for (const { id, product } of r.items)
    if (
      product &&
      ((product.url !== undefined && !/^https?:\/\/[^/]/.test(product.url)) ||
        (product.price !== undefined &&
          !(Number.isFinite(product.price) && product.price >= 0)) ||
        (product.seen !== undefined &&
          !/^\d{4}-\d{2}-\d{2}$/.test(product.seen)))
    )
      throw Error(
        `Invalid product of ${r.id}/${id}. Links start with https://, prices are euros from 0 and days look like 2026-12-31.`,
      );
  for (const i of r.items) {
    if (
      i.storedFor &&
      !r.items.some(
        (t) => t.id === i.storedFor && t.action === "extend" && !t.extension,
      )
    )
      throw Error("Missing table for " + i.id);
    const owner = i.parent ?? i.extension?.table;
    if (i.action === "drawer" && !i.parent)
      throw Error("Drawer needs a case: " + i.id);
    if (i.parent && i.extension) throw Error("Ambiguous owner: " + i.id);
    if (
      owner &&
      !r.items.some(
        (p) =>
          p.id === owner &&
          canEdit(p) &&
          !p.extension &&
          (!i.extension || p.action === "extend"),
      )
    )
      throw Error("Missing editable owner for " + i.id);
    if (furnishing(i) && !owner && !canEdit(i) && !i.fixedReason?.trim())
      throw Error("Explain fixed furnishing: " + i.id);
  }
  for (const l of r.links)
    if (![l.from, l.to].every((id) => r.items.some((i) => i.id === id)))
      throw Error(
        `Link in ${r.id} from ${l.from} to ${l.to} names a missing item.`,
      );
}
export function priority(m: Measure) {
  if (m.source === "manual" && m.confirmed) return 1;
  if (m.source === "drawing" && m.confirmed) return 2;
  if (m.source === "scan" && m.confirmed) return 3;
  if (m.source === "photo") return 4;
  return 5;
}
export function deriveSum(id: string, terms: Measure[]): Measure {
  return {
    id,
    source: "derived",
    confirmed: false,
    sum: terms.map((t) => t.id),
    value: terms.reduce((s, t) => s + t.value, 0),
    uncertainty: terms.reduce((s, t) => s + t.uncertainty, 0),
  };
}
