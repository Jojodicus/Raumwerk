// Clearances on the floor plane in assembly coordinates.
export type Flat = [number, number];
// Upright volume between two heights. Corners need no order.
export type Block = { corners: Flat[]; lo: number; hi: number };
const sides: Flat[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
const dot = (a: Flat, b: Flat) => a[0] * b[0] + a[1] * b[1];
export function turn([x, z]: Flat, yaw: number): Flat {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [x * c + z * s, z * c - x * s];
}
function span(corners: Flat[], axis: Flat): Flat {
  const values = corners.map((c) => dot(c, axis));
  return [Math.min(...values), Math.max(...values)];
}
export const shift = (b: Block, [x, z]: Flat): Block => ({
  ...b,
  corners: b.corners.map(([u, v]) => [u + x, v + z]),
});
// Distance to the wall. A floor can consist of several convex pieces.
export function reach(outlines: number[][][], o: Flat, d: Flat) {
  const pieces = outlines.flatMap((outline) => {
    const cuts = outline.flatMap(([ax, az], i) => {
      const [bx, bz] = outline[(i + 1) % outline.length];
      const [ex, ez] = [bx - ax, bz - az],
        det = ex * d[1] - ez * d[0];
      if (Math.abs(det) < 1e-9) return [];
      const [rx, rz] = [ax - o[0], az - o[1]],
        u = (rz * d[0] - rx * d[1]) / det;
      return u < -1e-6 || u > 1 + 1e-6 ? [] : [(ex * rz - ez * rx) / det];
    });
    return cuts.length > 1 ? [[Math.min(...cuts), Math.max(...cuts)]] : [];
  });
  let t = 0,
    inside = false;
  for (;;) {
    const next = pieces.find(([a, b]) => a <= t + 0.02 && b > t + 1e-6);
    if (!next) return inside ? t : NaN;
    t = next[1];
    inside = true;
  }
}
// Free distance on each side: right, front, left and back in the given frame.
// Negative values reach into a wall.
export function gaps(
  self: Block,
  others: Block[],
  outlines: number[][][],
  yaw: number,
) {
  return sides.map((side) => {
    const along = turn(side, yaw),
      across = turn([side[1], side[0]], yaw);
    const [lo, hi] = span(self.corners, along),
      [a, b] = span(self.corners, across);
    const mid = (lo + hi) / 2;
    let gap = Infinity;
    for (const k of [-0.98, -0.5, 0, 0.5, 0.98]) {
      const w = (a + b + k * (b - a)) / 2;
      const t = reach(
        outlines,
        [along[0] * mid + across[0] * w, along[1] * mid + across[1] * w],
        along,
      );
      if (!Number.isNaN(t)) gap = Math.min(gap, t - (hi - lo) / 2);
    }
    for (const o of others) {
      if (o.lo >= self.hi - 0.01 || o.hi <= self.lo + 0.01) continue;
      const [c, e] = span(o.corners, across);
      if (Math.min(b, e) - Math.max(a, c) < 0.01) continue;
      const free = span(o.corners, along)[0] - hi;
      if (free > -0.005) gap = Math.min(gap, Math.max(0, free));
    }
    return gap;
  });
}
// Middle of one side, where its clearance is shown.
export function edge(self: Block, side: number, yaw: number) {
  const along = turn(sides[side], yaw),
    across = turn([sides[side][1], sides[side][0]], yaw);
  const hi = span(self.corners, along)[1],
    [a, b] = span(self.corners, across);
  const point: Flat = [
    along[0] * hi + (across[0] * (a + b)) / 2,
    along[1] * hi + (across[1] * (a + b)) / 2,
  ];
  return { point, along };
}
// The closest place for a block where it touches nothing.
export function vacancy(
  self: Block,
  others: Block[],
  outlines: number[][][],
  yaw: number,
  margin = 0.04,
): Flat | undefined {
  const points = outlines.flat(),
    [xs, zs] = [0, 1].map((k) => points.map((p) => p[k]));
  const middle = [0, 1].map((k) => {
    const v = self.corners.map((c) => c[k]);
    return (Math.min(...v) + Math.max(...v)) / 2;
  });
  const axes = [turn([1, 0], yaw), turn([0, 1], yaw)];
  const near = others.filter(
    (o) => o.lo < self.hi - 0.01 && o.hi > self.lo + 0.01,
  );
  const moves: Flat[] = [[0, 0]];
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.12)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.12)
      moves.push([x - middle[0], z - middle[1]]);
  moves.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  return moves.find((by) => {
    const block = shift(self, by);
    const hits = near.some((o) =>
      axes.every((axis) => {
        const [a, b] = span(block.corners, axis),
          [c, d] = span(o.corners, axis);
        return Math.min(b, d) - Math.max(a, c) > -margin;
      }),
    );
    return (
      !hits &&
      gaps(block, [], outlines, yaw).every((n) => n >= 0 && n < Infinity)
    );
  });
}
// Correction that keeps a block inside the walls and closes small gaps.
export function settle(
  self: Block,
  others: Block[],
  outlines: number[][][],
  yaw: number,
  magnet = 0.07,
): Flat {
  const sum: Flat = [0, 0];
  for (const axis of [0, 1]) {
    const free = gaps(shift(self, sum), others, outlines, yaw);
    const [a, b] = [free[axis], free[axis + 2]];
    if (a < 0 && b < 0) continue;
    const near = Math.min(a, b);
    if (!Number.isFinite(near) || near > magnet) continue;
    const move = turn(sides[axis], yaw).map((n) => n * (a < b ? a : -b));
    sum[0] += move[0];
    sum[1] += move[1];
  }
  return sum;
}
