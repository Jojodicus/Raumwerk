import { box, cushion, ink, item, oak, steel, white } from "./kit.ts";
import type { Item, Part, V } from "../core/model.ts";
const fabric = "#aba593",
  linen = "#d9d4c7",
  dark = "#1d2022";
const legs = (w: number, h: number, d: number): Part[] =>
  [-1, 1].flatMap((a) =>
    [-1, 1].map((b) =>
      box([0.045, h, 0.045], ink, [
        a * (w / 2 - 0.055),
        h / 2,
        b * (d / 2 - 0.055),
      ]),
    ),
  );
const top = (w: number, h: number, d: number): Part => ({
  ...box([w, 0.045, d], oak, [0, h - 0.0225, 0]),
  radius: 0.018,
});
const table = (w: number, h: number, d: number) => [
  ...legs(w, h - 0.045, d),
  top(w, h, d),
];
// Case on a plinth with n doors.
const cupboard = (w: number, h: number, d: number, n: number): Part[] => [
  box([w - 0.12, 0.1, d - 0.08], ink, [0, 0.05, 0]),
  box([w, h - 0.1, d - 0.02], oak, [0, (h + 0.1) / 2, -0.01]),
  ...Array.from({ length: n }, (_, i) =>
    box([w / n - 0.004, h - 0.11, 0.02], oak, [
      ((i + 0.5) * w) / n - w / 2,
      (h + 0.1) / 2,
      d / 2 - 0.01,
    ]),
  ),
];
const seat = (w: number): Part[] => [
  cushion([w, 0.42, 0.9], fabric, [0, 0.21, 0]),
  cushion([w, 0.44, 0.2], fabric, [0, 0.64, -0.35]),
  ...[-1, 1].map((a) =>
    cushion([0.17, 0.23, 0.7], fabric, [a * (w / 2 - 0.085), 0.535, 0.1]),
  ),
];
const bed = (w: number, pillows: number): Part[] => [
  { ...box([w + 0.08, 0.3, 2.06], oak, [0, 0.18, 0]), radius: 0.02 },
  { ...box([w + 0.08, 0.95, 0.05], oak, [0, 0.475, -1.055]), radius: 0.02 },
  cushion([w, 0.2, 2], white, [0, 0.42, 0]),
  cushion([w + 0.03, 0.12, 1.4], linen, [0, 0.49, 0.29]),
  ...Array.from({ length: pillows }, (_, i) =>
    cushion([w / pillows - 0.12, 0.12, 0.42], white, [
      ((i + 0.5) * w) / pillows - w / 2,
      0.57,
      -0.72,
    ]),
  ),
];
const ceramic = (size: V, offset: V, extra: Partial<Part> = {}): Part => ({
  ...box(size, "#f6f6f3", offset),
  surface: "ceramic",
  radius: 0.02,
  ...extra,
});
const metal = (size: V, offset: V): Part => ({
  ...box(size, steel, offset, false),
  surface: "metal",
});
const chair = (w: number, back: boolean): Part[] => [
  ...legs(w, 0.37, 0.45),
  cushion([w, 0.09, 0.46], fabric, [0, 0.415, 0]),
  ...(back ? [cushion([w, 0.4, 0.07], fabric, [0, 0.66, -0.195])] : []),
];
// Name and parts of every piece. The middle stands at zero, the back towards
// -Z. Saved layouts hold the keys, so never rename or remove one.
const catalog = {
  sofa: ["Sofa", () => seat(2.1)],
  armchair: ["Armchair", () => seat(0.9)],
  "coffee-table": ["Coffee table", () => table(1.1, 0.42, 0.6)],
  tv: [
    "TV on a stand",
    () => [
      ...cupboard(1.6, 0.45, 0.4, 3),
      box([0.3, 0.02, 0.2], dark, [0, 0.46, 0]),
      box([0.06, 0.08, 0.04], dark, [0, 0.51, 0]),
      box([1.23, 0.71, 0.04], dark, [0, 0.905, 0]),
    ],
  ],
  table: ["Table", () => table(1.4, 0.755, 0.85)],
  chair: ["Chair", () => chair(0.49, true)],
  bench: ["Bench", () => chair(1.2, false)],
  desk: ["Desk", () => table(1.4, 0.74, 0.7)],
  bed: ["Double bed", () => bed(1.6, 2)],
  "single-bed": ["Single bed", () => bed(0.9, 1)],
  nightstand: ["Nightstand", () => cupboard(0.45, 0.5, 0.4, 1)],
  wardrobe: ["Wardrobe", () => cupboard(1.5, 2.1, 0.6, 3)],
  cabinet: ["Cabinet", () => cupboard(0.9, 2, 0.4, 2)],
  sideboard: ["Sideboard", () => cupboard(1.6, 0.78, 0.4, 4)],
  shelf: [
    "Shelf",
    () => [
      ...[-1, 1].map((a) => box([0.03, 1.8, 0.34], oak, [a * 0.435, 0.9, 0])),
      ...Array.from({ length: 6 }, (_, n) =>
        box([0.84, 0.03, 0.34], oak, [0, 0.015 + n * 0.354, 0]),
      ),
    ],
  ],
  rug: [
    "Rug",
    () => [
      {
        ...box([2, 0.012, 1.4], "#d8cfbd", [0, 0.006, 0], false),
        surface: "rug",
      },
    ],
  ],
  plant: [
    "Plant",
    () => [
      { ...box([0.36, 0.38, 0.36], "#a35439", [0, 0.19, 0]), shape: "pot" },
      ...Array.from({ length: 17 }, (_, i): Part => {
        const a = i * 2.4;
        return {
          ...box(
            [0.13, 0.75 + 0.2 * Math.cos(i), 0.08],
            i % 2 ? "#385746" : "#65815a",
            [0.14 * Math.cos(a), 0.68, 0.14 * Math.sin(a)],
            false,
          ),
          shape: "leaf",
          turn: [0.55 * Math.sin(a), 0, -0.55 * Math.cos(a)],
        };
      }),
    ],
  ],
  kitchen: [
    "Kitchen unit",
    () => [
      ...cupboard(2.4, 0.86, 0.6, 4),
      { ...box([2.4, 0.04, 0.62], "#77736b", [0, 0.88, 0]), surface: "stone" },
      box([0.58, 0.008, 0.5], dark, [0.6, 0.904, 0], false),
      metal([0.5, 0.008, 0.4], [-0.6, 0.904, 0.02]),
      metal([0.03, 0.24, 0.03], [-0.6, 1.02, -0.24]),
      metal([0.025, 0.025, 0.18], [-0.6, 1.13, -0.15]),
    ],
  ],
  fridge: [
    "Fridge",
    () => [
      ceramic([0.6, 1.8, 0.62], [0, 0.9, -0.01]),
      metal([0.02, 0.5, 0.03], [0.25, 1.2, 0.315]),
    ],
  ],
  washer: [
    "Washing machine",
    () => [
      ceramic([0.6, 0.85, 0.6], [0, 0.425, 0]),
      {
        ...box([0.34, 0.02, 0.34], ink, [0, 0.45, 0.305], false),
        round: true,
        turn: [Math.PI / 2, 0, 0],
      },
    ],
  ],
  toilet: [
    "Toilet",
    () => [
      ceramic([0.38, 0.4, 0.5], [0, 0.2, 0.1], { radius: 0.1 }),
      ceramic([0.4, 0.8, 0.18], [0, 0.4, -0.24]),
    ],
  ],
  washbasin: [
    "Washbasin",
    () => [
      ceramic([0.2, 0.72, 0.2], [0, 0.36, -0.1]),
      ceramic([0.6, 0.14, 0.45], [0, 0.79, 0]),
      metal([0.03, 0.14, 0.03], [0, 0.93, -0.17]),
      metal([0.025, 0.025, 0.12], [0, 0.99, -0.12]),
    ],
  ],
  shower: [
    "Shower",
    () => [
      ceramic([0.9, 0.06, 0.9], [0, 0.03, 0]),
      ...[
        box([0.012, 1.94, 0.9], "#dcebea", [0.444, 1.03, 0]),
        box([0.45, 1.94, 0.012], "#dcebea", [0.213, 1.03, 0.444]),
      ].map((b): Part => ({ ...b, surface: "glass" })),
      metal([0.025, 1.1, 0.025], [0, 1.5, -0.42]),
      metal([0.2, 0.015, 0.2], [0, 2.05, -0.33]),
    ],
  ],
  bathtub: [
    "Bathtub",
    () => [
      ceramic([1.7, 0.1, 0.75], [0, 0.05, 0]),
      ...[-1, 1].flatMap((s) => [
        ceramic([1.7, 0.46, 0.07], [0, 0.33, s * 0.34]),
        ceramic([0.09, 0.46, 0.61], [s * 0.805, 0.33, 0]),
      ]),
      metal([0.18, 0.05, 0.05], [0, 0.6, -0.34]),
    ],
  ],
} satisfies Record<string, [name: string, parts: () => Part[]]>;
export type Kind = keyof typeof catalog;
export const kinds = Object.keys(catalog) as Kind[];
export const kindName = (kind: Kind) => catalog[kind][0];
export const furniture = (kind: Kind, id: string, p: V): Item => {
  if (!kinds.includes(kind))
    throw Error(`No furniture "${kind}". Choose from ${kinds.join(", ")}.`);
  const [name, parts] = catalog[kind];
  return { ...item(id, name, p, parts(), "Furniture"), editable: true };
};
