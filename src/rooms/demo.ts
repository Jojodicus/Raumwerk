import * as k from "../components/kit.ts";
import type { Room, V, Item, Product } from "../core/model.ts";
const { box, cushion, item, white, oak, ink } = k;
const right = Math.PI / 2;
export function shell(
  id: string,
  name: string,
  w: number,
  d: number,
  h: number,
  owner: boolean,
): Room {
  const t = 0.16,
    gap = 1.1,
    top = 2.2,
    x = owner ? w + t / 2 : -t / 2,
    // Front and back close the corners. The owner covers the shared one.
    from = owner ? -t : 0,
    long = w + t - from;
  const items = [
    k.floor(w, d),
    k.ceiling(w, d, h),
    k.wall(
      "back",
      [from, 0, -t / 2],
      0,
      [0, 0, -1],
      long,
      h,
      t,
      k.wallRun(long, h, t, [
        {
          from: w / 2 - 1.2 - from,
          to: w / 2 + 1.2 - from,
          sill: 0.82,
          top: 2.32,
        },
      ]),
    ),
    {
      ...item(
        "window",
        "Window",
        [w / 2, 0.82, -t / 2],
        k.windowParts(2.4, 1.5),
      ),
      cut: [0, 0, -1] as V,
    },
    k.wall("front", [from + long / 2, 0, d + t / 2], 0, [0, 0, 1], long, h, t),
    k.wall(
      "outside",
      [owner ? -t / 2 : w + t / 2, 0, d / 2],
      right,
      [owner ? -1 : 1, 0, 0],
      d,
      h,
      t,
    ),
    k.fixture([w / 2, h - 0.19, d / 2], 15),
    k.electrical([0.6, 0.3, 0], 0, false),
  ];
  if (owner)
    items.push(
      item(
        "threshold",
        "Threshold",
        [x, -0.08, d / 2],
        [box([t, 0.16, d], oak)],
      ),
      item(
        "partition",
        "Partition",
        [x, 0, d / 2],
        k.opening(d, h, t, gap, top),
        "Architecture",
        right,
      ),
      item(
        "frame",
        "Door frame",
        [x, 0, d / 2],
        k.frame(gap, top, t + 0.03),
        "Architecture",
        right,
      ),
      k.door(
        [x, 0, d / 2 + (gap - 0.1) / 2],
        right,
        gap - 0.1,
        top - 0.05,
        -right,
      ),
      k.electrical([w, 1.05, d / 2 - 0.8], -right, true),
    );
  items.push(
    item(
      "plant",
      "Houseplant",
      [0.46, 0, 0.43],
      [
        {
          ...box([0.42, 0.45, 0.42], "#a35439", [0, 0.225, 0]),
          shape: "pot",
        },
        ...Array.from({ length: 21 }, (_, j) => ({
          ...box(
            [0.15, 0.85 + 0.32 * Math.cos(j), 0.1],
            j % 2 ? "#385746" : "#65815a",
            [0.18 * Math.cos(j * 2.4), 0.78, 0.18 * Math.sin(j * 2.4)],
            false,
          ),
          shape: "leaf" as const,
          tilt: -0.6 * Math.cos(j * 2.4),
        })),
      ],
      "Decoration",
    ),
  );
  return {
    id,
    name,
    origin: "rear left finished corner",
    items,
    ports: [
      {
        id: "passage",
        owner,
        type: "door",
        p: [x, 0, d / 2],
        yaw: owner ? right : -right,
        width: gap,
        height: top,
        depth: t,
        sill: 0,
      },
    ],
    measures: Object.entries({
      width: w,
      depth: d,
      height: h,
      wall: t,
      gap,
      top,
    }).map(([id, value]) => ({
      id,
      value,
      source: "assumption",
      confirmed: false,
      uncertainty: 0,
    })),
    references: [],
    unknowns: ["Synthetic"],
    links: owner ? [{ kind: "power", from: "switch", to: "lamp" }] : [],
  };
}
const furniture = (
  id: string,
  name: string,
  p: V,
  parts: Item["parts"],
  product?: Product,
): Item => ({
  ...item(
    id,
    name,
    p,
    parts.map((b) =>
      id !== "table" && !b.surface && b.color !== ink
        ? { ...b, surface: "fabric" }
        : b,
    ),
    "Furniture",
  ),
  editable: true,
  ...(product && { product }),
});
export function lounge() {
  const r = shell("studio", "Living room", 4.6, 4, 2.7, true);
  const green = "#526e65";
  r.items.push(
    furniture(
      "sofa",
      "Sofa",
      [0.63, 0, 2.08],
      [
        cushion([0.95, 0.32, 2.62], green, [0, 0.24, 0]),
        cushion([0.22, 0.65, 2.6], green, [-0.4, 0.56, 0]),
        ...[-1, 1].flatMap((s) => [
          cushion([1, 0.49, 0.19], green, [0, 0.4, s * 1.23]),
          cushion([0.8, 0.18, 1.12], "#78938a", [0.1, 0.46, s * 0.56]),
          cushion([0.23, 0.46, 1.09], "#68877d", [-0.2, 0.72, s * 0.56]),
          {
            ...cushion(
              [0.24, 0.44, 0.46],
              s === 1 ? "#ce7346" : white,
              [0.04, 0.72, s * 0.88],
              false,
            ),
            shape: "pillow" as const,
            tilt: 0.28,
          },
          ...[-1, 1].map((x) =>
            box([0.055, 0.12, 0.055], ink, [x * 0.36, 0.06, s * 1.14], false),
          ),
        ]),
      ],
      { url: "https://example.com/sofa", price: 1249, seen: "2026-12-31" },
    ),
    item(
      "rug",
      "Rug",
      [1.85, 0.009, 2],
      [
        {
          ...box([2.62, 0.018, 3.04], "#e1d3bb", [0, 0, 0], false),
          surface: "rug",
        },
      ],
      "Decoration",
    ),
    furniture(
      "table",
      "Coffee table",
      [1.97, 0, 2],
      [
        { ...box([1.07, 0.08, 1.07], oak, [0, 0.42, 0]), round: true },
        { ...box([0.52, 0.38, 0.52], ink, [0, 0.21, 0]), round: true },
        box([0.29, 0.04, 0.22], white, [0.1, 0.48, 0], false),
        box([0.3, 0.008, 0.23], "#355251", [0.1, 0.504, 0], false),
        {
          ...box([0.13, 0.14, 0.13], "#c9b9a2", [-0.18, 0.53, 0.14], false),
          round: true,
        },
        {
          ...box([0.108, 0.008, 0.108], "#442b20", [-0.18, 0.6, 0.14], false),
          round: true,
        },
      ],
      { price: 189.5 },
    ),
    k.cabinet([3.62, 0, 0.29], 1.45),
    k.drawer([3.62, 0.65, 0.29], 1.45),
    item(
      "art",
      "Wall art",
      [0.032, 1.61, 2],
      [
        box([0.05, 1.34, 1.84], ink),
        box([0.06, 1.25, 1.75], white),
        box([0.07, 0.9, 0.68], "#bb5937", [0, 0, 0.32]),
        box([0.07, 0.55, 0.49], green, [0, -0.17, -0.37]),
      ],
      "Decoration",
    ),
  );
  return r;
}
export function bedroom() {
  const r = shell("sleep", "Bedroom", 3.6, 4, 2.7, false);
  r.items.push(
    furniture(
      "bed",
      "Bed",
      [2.39, 0, 2],
      [
        { ...box([2.14, 0.32, 1.84], oak, [0, 0.2, 0]), radius: 0.03 },
        cushion([2, 0.23, 1.8], white, [0, 0.46, 0]),
        { ...box([0.14, 1, 1.94], oak, [1.06, 0.5, 0]), radius: 0.03 },
        cushion([1.35, 0.17, 1.86], "#99a9b5", [-0.35, 0.62, 0]),
        ...[-1, 1].map((s) => ({
          ...cushion([0.51, 0.22, 0.75], white, [0.68, 0.66, s * 0.42], false),
          shape: "pillow" as const,
          tilt: 0.14,
        })),
        cushion([0.19, 0.08, 1.87], "#ced5d7", [0.19, 0.72, 0], false),
        cushion([0.46, 0.06, 1.89], "#b86643", [-0.63, 0.73, 0]),
        ...[-1, 1].map((s) =>
          cushion(
            [0.46, 0.38, 0.04],
            "#b86643",
            [-0.63, 0.55, s * 0.94],
            false,
          ),
        ),
      ],
      { url: "https://example.com/bed", price: 899 },
    ),
  );
  return r;
}
