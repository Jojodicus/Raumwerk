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
    throw Error("Incompatible ports");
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
  surface?: "wood" | "fabric" | "sky" | "rug" | "glass";
  shape?: "leaf" | "drape" | "pot" | "pillow";
};
export type Item = Pose & {
  id: string;
  name: string;
  layer: Layer;
  parts: Part[];
  action?: "door" | "drawer" | "switch";
  limit?: number;
  light?: number;
  cut?: V;
  editable?: boolean;
};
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
  title: string;
  badge: string;
  // Browser storage key. Every project needs its own.
  storage: string;
  // The first room sits at the origin. A second joins through ports[0].
  rooms: [Room] | [Room, Room];
  // Walking start. Yaw zero looks along -Z.
  start: { x: number; z: number; yaw: number; pitch?: number };
  // Overview centre on the floor plane.
  focus: { x: number; z: number };
};
export function motion(item: Item, t: number): Pose {
  const travel = (item.limit ?? 0) * Math.min(1, Math.max(0, t));
  return {
    p: item.action === "drawer" ? transform(item, [0, 0, travel]) : item.p,
    yaw: item.yaw + (item.action === "door" ? travel : 0),
  };
}
export function validate(r: Room) {
  const ids = [...r.items, ...r.ports, ...r.measures].map((x) => x.id);
  if (new Set(ids).size !== ids.length) throw Error("Duplicate ID");
  for (const p of r.ports)
    if (
      ![p.width, p.height, p.depth].every((n) => Number.isFinite(n) && n > 0) ||
      p.p[1] !== p.sill
    )
      throw Error("Invalid port " + p.id);
  for (const m of r.measures)
    if (
      !Number.isFinite(m.value) ||
      m.uncertainty < 0 ||
      Math.abs(residual(m, r.measures)) > (m.tolerance ?? 0.001)
    )
      throw Error("Conflict " + m.id + " " + residual(m, r.measures));
  for (const i of r.items)
    for (const b of i.parts)
      if (!b.size.every((n) => n > 0 && Number.isFinite(n))) throw Error(i.id);
  for (const l of r.links)
    if (![l.from, l.to].every((id) => r.items.some((i) => i.id === id)))
      throw Error("Missing endpoint");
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
