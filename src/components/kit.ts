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
// Upholstery, bedding and other soft shapes.
export const cushion = (
  size: V,
  color: string,
  offset: V = [0, 0, 0],
  solid = true,
): Part => ({
  ...box(size, color, offset, solid),
  surface: "fabric",
  radius: 0.055,
});
// Painted wall and ceiling surface.
const painted = (size: V, offset?: V): Part => ({
  ...box(size, white, offset),
  surface: "plaster",
});
const metal = (
  color: string,
  size: V,
  offset: V,
  extra: Partial<Part> = {},
): Part => ({ ...box(size, color, offset, false), surface: "metal", ...extra });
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
    [painted([w, 0.12, d])],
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
      painted([side, h, t], [(s * (gap + side)) / 2, h / 2, 0]),
    ),
    painted([gap, h - top, t], [0, (h + top) / 2, 0]),
    ...(sill ? [painted([gap, sill, t], [0, sill / 2, 0])] : []),
  ];
}
// Upright polygon in XY, extruded along Z. Points sit in item coordinates.
export function prism(
  points: [number, number][],
  depth: number,
  z = 0,
  color = white,
  solid = true,
): Part {
  const [x0, y0, x1, y1] = bounds(points),
    x = (x0 + x1) / 2,
    y = (y0 + y1) / 2;
  return {
    ...box([x1 - x0, y1 - y0, depth], color, [x, y, z], solid),
    shape: "prism",
    outline: points.map(([u, v]) => [u - x, v - y]),
  };
}
// Flat polygon in XZ around height y.
export function slab(
  points: [number, number][],
  thickness: number,
  y = 0,
  color = white,
  solid = true,
): Part {
  const [x0, z0, x1, z1] = bounds(points),
    x = (x0 + x1) / 2,
    z = (z0 + z1) / 2;
  return {
    ...box([x1 - x0, thickness, z1 - z0], color, [x, y, z], solid),
    shape: "slab",
    outline: points.map(([u, v]) => [u - x, v - z]),
  };
}
const bounds = (points: [number, number][]) => {
  const [u, v] = [points.map((p) => p[0]), points.map((p) => p[1])];
  return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)];
};
export type Gap = {
  from: number;
  to: number;
  top: number;
  sill?: number;
  // Height of a slanted head at the far edge.
  topEnd?: number;
};
// Wall from local X zero to length with ordered openings anywhere along it. A
// profile of [x, height] points replaces the height under a sloped ceiling.
export function wallRun(
  length: number,
  h: number,
  t: number,
  gaps: Gap[] = [],
  profile: [number, number][] = [
    [0, h],
    [length, h],
  ],
) {
  const parts: Part[] = [];
  const height = (x: number) => {
    const i = Math.max(
      1,
      profile.findIndex((p) => p[0] >= x - 1e-9),
    );
    const [[a, y0], [b, y1]] = [profile[i - 1], profile[i]];
    return y0 + ((y1 - y0) * (x - a)) / (b - a);
  };
  // Heights at the left and right edge.
  const piece = (a: number, b: number, low: number[], high: number[]) => {
    if (b - a < 1e-6 || Math.max(high[0] - low[0], high[1] - low[1]) < 1e-6)
      return;
    if (low[0] === low[1] && Math.abs(high[0] - high[1]) < 1e-6)
      parts.push(
        painted(
          [b - a, high[0] - low[0], t],
          [(a + b) / 2, (low[0] + high[0]) / 2, 0],
        ),
      );
    else
      parts.push({
        ...prism(
          [
            [a, low[0]],
            [b, low[1]],
            [b, high[1]],
            [a, high[0]],
          ],
          t,
        ),
        surface: "plaster",
      });
  };
  // Splits at bends of the profile. The last bound is the wall top.
  const column = (a: number, b: number, low: number[], high?: number[]) => {
    const at = [
      a,
      ...profile.map((p) => p[0]).filter((x) => x > a + 1e-6 && x < b - 1e-6),
      b,
    ];
    const mix = (v: number[], x: number) =>
      v[0] + ((v[1] - v[0]) * (x - a)) / (b - a);
    if (high) return piece(a, b, low, high);
    for (let i = 1; i < at.length; i++)
      piece(
        at[i - 1],
        at[i],
        [mix(low, at[i - 1]), mix(low, at[i])],
        [height(at[i - 1]), height(at[i])],
      );
  };
  let x = 0;
  for (const g of gaps) {
    if (g.from < x - 1e-9 || g.to <= g.from || g.to > length + 1e-9)
      throw Error("Openings must be ordered and inside the wall");
    const sill = g.sill ?? 0;
    if (g.from > x) column(x, g.from, [0, 0]);
    column(g.from, g.to, [0, 0], [sill, sill]);
    column(g.from, g.to, [g.top, g.topEnd ?? g.top]);
    x = g.to;
  }
  if (length > x) column(x, length, [0, 0]);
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
  parts = [painted([w, h, t], [0, h / 2, 0])],
): Item => ({ ...item(id, "Wall", p, parts, "Architecture", yaw), cut });
export const frame = (w: number, h: number, t: number) => [
  ...[-1, 1].map((s) =>
    box([0.05, h, t], oak, [(s * (w - 0.05)) / 2, h / 2, 0]),
  ),
  box([w, 0.05, t], oak, [0, h - 0.025, 0]),
];
export const brass = "#c9a04e",
  steel = "#c4c7c9";
export type DoorStyle = {
  color?: string;
  // Lever, roses and hinges.
  fittings?: string;
  // Horizontal grooves instead of a flush leaf.
  grooves?: number;
  handleHeight?: number;
};
// Lever on both faces. The lever points to the hinge at local X zero.
function lever(x: number, y: number, face: number, color: string) {
  return [-1, 1].flatMap((s) => [
    metal(color, [0.052, 0.008, 0.052], [x, y, s * (face + 0.004)], {
      round: true,
      turn: [Math.PI / 2, 0, 0],
    }),
    metal(color, [0.018, 0.045, 0.018], [x, y, s * (face + 0.03)], {
      round: true,
      turn: [Math.PI / 2, 0, 0],
    }),
    metal(color, [0.135, 0.02, 0.015], [x - 0.055, y, s * (face + 0.052)], {
      radius: 0.0072,
    }),
    metal(color, [0.052, 0.006, 0.052], [x, y - 0.075, s * (face + 0.003)], {
      round: true,
      turn: [Math.PI / 2, 0, 0],
    }),
    box([0.007, 0.018, 0.002], ink, [x, y - 0.077, s * (face + 0.0065)], false),
  ]);
}
export const door = (
  p: V,
  yaw: number,
  w: number,
  h: number,
  limit = Math.PI / 2,
  {
    color = "#8a6045",
    fittings = steel,
    grooves = 0,
    handleHeight = 1.05,
  }: DoorStyle = {},
): Item => ({
  ...item(
    "door",
    "Door",
    p,
    [
      {
        ...box([w, h, 0.04], color, [w / 2, h / 2, 0]),
        surface: "wood",
        radius: 0.002,
      },
      ...[-1, 1].flatMap((side) =>
        Array.from({ length: grooves }, (_, i) =>
          box(
            [w - 0.035, 0.005, 0.002],
            "#422e23",
            [w / 2, (h * (i + 1)) / (grooves + 1), side * 0.02],
            false,
          ),
        ),
      ),
      ...lever(w - 0.065, handleHeight, 0.02, fittings),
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
  box([0.045, h - 0.106, 0.088], white, [0, h / 2, 0]),
  box([w + 0.12, 0.055, 0.3], white),
  // The picture sits behind the pane, so the glass can reflect the room.
  {
    ...box([w, h, 0.008], "#9fbac8", [0, h / 2, -0.036]),
    surface: "sky" as const,
  },
  {
    ...box([w - 0.1, h - 0.1, 0.012], "#dcebea", [0, h / 2, 0.01], false),
    surface: "glass" as const,
  },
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
        box([0.04, 0.23, 0.5], oak, [(s * (w - 0.04)) / 2, 0.655, 0]),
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
  parent: "cabinet",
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
// Centre distance of neighbouring boxes in one frame.
export const boxPitch = 0.071;
// Vertical frame. The first box is the lowest and sits at the item origin. A
// horizontal one runs along local X.
export const plate = (boxes = 1, across = false): Part => {
  const long = (boxes - 1) * boxPitch;
  return {
    ...box(
      [0.081 + (across ? long : 0), 0.081 + (across ? 0 : long), 0.01],
      "#f4f3ee",
      [across ? long / 2 : 0, across ? 0 : long / 2, 0.005],
      false,
    ),
    surface: "ceramic",
    radius: 0.004,
  };
};
export const rocker = (): Part[] => [
  { ...box([0.057, 0.057, 0.006], "#d8d7d2", [0, 0, 0.011], false) },
  {
    ...box([0.055, 0.055, 0.008], "#f8f7f3", [0, 0, 0.0145], false),
    surface: "ceramic",
    radius: 0.002,
    turn: [0.07, 0, 0],
  },
];
export const socketInsert = (): Part[] => {
  const disc = (d: number, t: number, color: string, z: number): Part => ({
    ...box([d, t, d], color, [0, 0, z], false),
    round: true,
    turn: [Math.PI / 2, 0, 0],
  });
  return [
    {
      ...box([0.055, 0.055, 0.004], "#f8f7f3", [0, 0, 0.0115], false),
      surface: "ceramic",
      radius: 0.0018,
    },
    disc(0.043, 0.001, "#a9a8a3", 0.0138),
    disc(0.039, 0.001, "#e2e1dc", 0.0145),
    ...[-1, 1].flatMap((s) => [
      {
        ...disc(0.0055, 0.001, "#1b1b1b", 0.0153),
        offset: [s * 0.0095, 0, 0.0153] as V,
      },
      metal(steel, [0.006, 0.004, 0.003], [0, s * 0.0175, 0.0155]),
    ]),
  ];
};
export const electrical = (p: V, yaw: number, isSwitch: boolean): Item => ({
  ...item(
    isSwitch ? "switch" : "socket",
    isSwitch ? "Light switch" : "Socket",
    p,
    [plate(), ...(isSwitch ? rocker() : socketInsert())],
    "Electrical",
    yaw,
  ),
  action: isSwitch ? "switch" : undefined,
});
