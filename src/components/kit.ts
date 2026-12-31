import type { Item, Layer, Part, V } from "../core/model.ts";
export const oak = "#b78559",
  white = "#f3eee1",
  ink = "#303435";
export const box = (
  size: V,
  color: string,
  offset: V = [0, 0, 0],
  solid = true,
): Part => ({
  size,
  color,
  offset,
  solid,
  surface: color === oak ? "wood" : undefined,
});
export const item = (
  id: string,
  name: string,
  p: V,
  parts: Part[],
  layer: Layer = "Architecture",
  yaw = 0,
): Item => ({ id, name, p, parts, layer, yaw });
export const floor = (w: number, d: number) =>
  item("floor", "Floor", [w / 2, -0.08, d / 2], [box([w, 0.16, d], oak)]);
export const ceiling = (w: number, d: number, h: number): Item => ({
  ...item(
    "ceiling",
    "Ceiling",
    [w / 2, h + 0.06, d / 2],
    [box([w, 0.12, d], white)],
  ),
  cut: [0, 1, 0],
});
export function opening(
  w: number,
  h: number,
  t: number,
  gap: number,
  top: number,
  sill = 0,
) {
  const side = (w - gap) / 2;
  return [
    ...[-1, 1].map((s) =>
      box([side, h, t], white, [(s * (gap + side)) / 2, h / 2, 0]),
    ),
    box([gap, h - top, t], white, [0, (h + top) / 2, 0]),
    ...(sill ? [box([gap, sill, t], white, [0, sill / 2, 0])] : []),
  ];
}
export type Gap = { from: number; to: number; top: number; sill?: number };
// Wall from local X zero to length with ordered openings anywhere along it.
export function wallRun(
  length: number,
  h: number,
  t: number,
  gaps: Gap[] = [],
) {
  const parts: Part[] = [];
  const slab = (a: number, b: number, y0: number, y1: number) => {
    if (b - a > 1e-6 && y1 - y0 > 1e-6)
      parts.push(
        box([b - a, y1 - y0, t], white, [(a + b) / 2, (y0 + y1) / 2, 0]),
      );
  };
  let x = 0;
  for (const g of gaps) {
    if (g.from < x || g.to <= g.from || g.to > length)
      throw Error("Openings must be ordered and inside the wall");
    slab(x, g.from, 0, h);
    slab(g.from, g.to, 0, g.sill ?? 0);
    slab(g.from, g.to, g.top, h);
    x = g.to;
  }
  slab(x, length, 0, h);
  return parts;
}
export const wall = (
  id: string,
  p: V,
  yaw: number,
  cut: V,
  w: number,
  h: number,
  t: number,
  parts = [box([w, h, t], white, [0, h / 2, 0])],
): Item => ({ ...item(id, "Wall", p, parts, "Architecture", yaw), cut });
export const frame = (w: number, h: number, t: number) => [
  ...[-1, 1].map((s) =>
    box([0.05, h, t], oak, [(s * (w - 0.05)) / 2, h / 2, 0]),
  ),
  box([w, 0.05, t], oak, [0, h - 0.025, 0]),
];
export const door = (
  p: V,
  yaw: number,
  w: number,
  h: number,
  limit = Math.PI / 2,
): Item => ({
  ...item(
    "door",
    "Door",
    p,
    [
      { ...box([w, h, 0.044], "#8a6045", [w / 2, h / 2, 0]), surface: "wood" },
      ...[-1, 1].flatMap((side) => [
        ...Array.from({ length: 5 }, (_, i) =>
          box(
            [w - 0.035, 0.005, 0.002],
            "#422e23",
            [w / 2, (h * (i + 1)) / 6, side * 0.022],
            false,
          ),
        ),
        box([0.055, 0.18, 0.012], ink, [w - 0.08, 1, side * 0.027], false),
      ]),
      box([0.16, 0.038, 0.16], ink, [w - 0.13, 1, 0], false),
    ],
    "Architecture",
    yaw,
  ),
  action: "door",
  limit,
});
export const windowParts = (w: number, h: number) => [
  ...frame(w, h, 0.09),
  box([w, 0.05, 0.1], oak),
  box([0.045, h, 0.09], white, [0, h / 2, 0]),
  box([w + 0.12, 0.055, 0.3], white),
  { ...box([w, h, 0.016], "#9fbac8", [0, h / 2, 0]), surface: "sky" as const },
  ...[-1, 1].map((side) => ({
    ...box(
      [0.32, h + 0.22, 0.085],
      "#e9dcc2",
      [side * (w / 2 - 0.07), h / 2 + 0.065, 0.19],
      false,
    ),
    shape: "drape" as const,
    surface: "fabric" as const,
  })),
  box([w + 0.5, 0.026, 0.03], ink, [0, h + 0.16, 0.17], false),
];
export const cabinet = (p: V, w: number): Item =>
  item(
    "cabinet",
    "Sideboard",
    p,
    [
      box([w, 0.54, 0.5], "#684632", [0, 0.27, 0]),
      ...Array.from({ length: 32 }, (_, j) =>
        box(
          [w / 36, 0.48, 0.024],
          oak,
          [((j - 15.5) * w) / 32, 0.285, 0.255],
          false,
        ),
      ),
      box([w, 0.05, 0.5], oak, [0, 0.79, 0]),
      ...[-1, 1].map((s) =>
        box([0.04, 0.23, 0.5], oak, [(s * (w - 0.04)) / 2, 0.65, 0]),
      ),
    ],
    "Furniture",
  );
export const drawer = (p: V, w: number): Item => ({
  ...item(
    "drawer",
    "Drawer",
    p,
    [
      box([w - 0.1, 0.21, 0.04], "#d2a477", [0, 0, 0.24]),
      box([w - 0.12, 0.025, 0.44], ink, [0, -0.09, 0]),
      box([0.2, 0.025, 0.04], ink, [0, 0, 0.28], false),
    ],
    "Furniture",
  ),
  action: "drawer",
  limit: 0.38,
});
export const fixture = (p: V, power: number): Item => ({
  ...item(
    "lamp",
    "Ceiling lamp",
    p,
    [{ ...box([0.45, 0.08, 0.45], white, [0, 0.14, 0], false), round: true }],
    "Lighting",
  ),
  light: power,
  cut: [0, 1, 0],
});
export const electrical = (p: V, yaw: number, isSwitch: boolean): Item => ({
  ...item(
    isSwitch ? "switch" : "socket",
    isSwitch ? "Light switch" : "Socket",
    p,
    [
      box([0.14, 0.14, 0.025], white, [0, 0, 0], false),
      box([0.095, 0.095, 0.03], ink, [0, 0, 0.018], false),
    ],
    "Electrical",
    yaw,
  ),
  action: isSwitch ? "switch" : undefined,
});
