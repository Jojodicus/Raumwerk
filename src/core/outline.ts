import { transform, type Item, type Part, type Pose } from "./model.ts";
// Convex outlines on the floor plane.
export type Outline = number[][];
// What a part covers seen from above, or cut at a height above the floor.
export function footprint(
  room: Pose,
  item: Item,
  b: Part,
  height?: number,
): Outline {
  const [, h, d] = b.size;
  let [w] = b.size,
    middle = 0;
  if (height !== undefined) {
    const y = height - room.p[1] - item.p[1] - b.offset[1];
    if (Math.abs(y) > h / 2) return [];
    if (b.shape === "prism") {
      const cuts = b.outline!.flatMap(([u, v], i, all) => {
        const [p, q] = all[(i + 1) % all.length];
        return Math.min(v, q) <= y && Math.max(v, q) >= y
          ? v === q
            ? [u, p]
            : [u + ((p - u) * (y - v)) / (q - v)]
          : [];
      });
      w = Math.max(...cuts) - Math.min(...cuts);
      middle = (Math.max(...cuts) + Math.min(...cuts)) / 2;
    }
  }
  const flat =
    b.shape === "slab"
      ? b.outline!
      : [
          [middle - w / 2, -d / 2],
          [middle + w / 2, -d / 2],
          [middle + w / 2, d / 2],
          [middle - w / 2, d / 2],
        ];
  return flat.map(([u, v]) => {
    const [x, , z] = transform(
      room,
      transform(item, [b.offset[0] + u, 0, b.offset[2] + v]),
    );
    return [x, z];
  });
}
// Zero inside.
export function distance(outline: Outline, x: number, z: number) {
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
// Exact area of outlines that may overlap. Between two neighbouring corners or
// crossings the covered width changes evenly, so its middle value counts.
export function area(outlines: Outline[]) {
  const edges = outlines.flatMap((o) =>
    o.map((a, i) => [a, o[(i + 1) % o.length]]),
  );
  const stops = edges.flatMap(([a, b], i) => [
    a[0],
    ...edges.slice(i + 1).flatMap(([c, d]) => {
      const [ux, uz, vx, vz] = [
          b[0] - a[0],
          b[1] - a[1],
          d[0] - c[0],
          d[1] - c[1],
        ],
        det = ux * vz - uz * vx,
        t = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / det;
      return Math.abs(det) > 1e-12 && t > 0 && t < 1 ? [a[0] + t * ux] : [];
    }),
  ]);
  stops.sort((p, q) => p - q);
  let sum = 0;
  for (let i = 1; i < stops.length; i++) {
    const [from, to] = [stops[i - 1], stops[i]],
      x = (from + to) / 2;
    if (to - from < 1e-9) continue;
    const spans = outlines
      .map((o) =>
        o.flatMap(([ax, az], j) => {
          const [bx, bz] = o[(j + 1) % o.length];
          return ax < x !== bx < x
            ? [az + ((bz - az) * (x - ax)) / (bx - ax)]
            : [];
        }),
      )
      .filter((cuts) => cuts.length)
      .map((cuts) => [Math.min(...cuts), Math.max(...cuts)])
      .sort((p, q) => p[0] - q[0]);
    let end = -Infinity;
    for (const [low, high] of spans) {
      sum += (to - from) * Math.max(0, high - Math.max(low, end));
      end = Math.max(end, high);
    }
  }
  return sum;
}
