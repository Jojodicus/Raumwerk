import { box, cushion, ink, item, oak } from "./kit.ts";
import type { Part, V } from "../core/model";
export const kinds = [
  "bench",
  "table",
  "chair",
  "sideboard",
  "shelf",
  "sofa",
  "cabinet",
] as const;
export type Kind = (typeof kinds)[number];
export function furniture(kind: Kind, id: string, p: V) {
  const parts: Part[] = [];
  const legs = (w: number, h: number, d: number) => {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        parts.push(
          box([0.045, h, 0.045], ink, [
            a * (w / 2 - 0.055),
            h / 2,
            b * (d / 2 - 0.055),
          ]),
        );
  };
  const fabric = "#aba593";
  switch (kind) {
    case "bench":
    case "chair": {
      const w = kind === "bench" ? 1.2 : 0.49;
      legs(w, 0.37, 0.45);
      parts.push(cushion([w, 0.09, 0.46], fabric, [0, 0.415, 0]));
      if (kind === "chair")
        parts.push(cushion([w, 0.4, 0.07], fabric, [0, 0.66, -0.195]));
      break;
    }
    case "table":
      legs(1.4, 0.71, 0.85);
      parts.push({
        ...box([1.4, 0.045, 0.85], oak, [0, 0.7325, 0]),
        radius: 0.018,
      });
      break;
    case "sofa":
      parts.push(
        cushion([2.1, 0.42, 0.9], fabric, [0, 0.21, 0]),
        cushion([2.1, 0.44, 0.2], fabric, [0, 0.64, -0.35]),
      );
      for (const a of [-1, 1])
        parts.push(cushion([0.17, 0.23, 0.7], fabric, [a * 0.965, 0.535, 0.1]));
      break;
    case "shelf":
      for (const a of [-1, 1])
        parts.push(box([0.03, 1.8, 0.34], oak, [a * 0.435, 0.9, 0]));
      for (let n = 0; n < 6; n++)
        parts.push(box([0.84, 0.03, 0.34], oak, [0, 0.015 + n * 0.354, 0]));
      break;
    default: {
      const high = kind === "cabinet",
        w = high ? 0.9 : 1.6,
        h = high ? 2 : 0.78,
        n = high ? 2 : 4;
      parts.push(
        box([w - 0.12, 0.1, 0.32], ink, [0, 0.05, 0]),
        box([w, h - 0.1, 0.38], oak, [0, (h + 0.1) / 2, -0.01]),
      );
      for (let i = 0; i < n; i++)
        parts.push(
          box([w / n - 0.004, h - 0.11, 0.02], oak, [
            ((i + 0.5) * w) / n - w / 2,
            (h + 0.1) / 2,
            0.19,
          ]),
        );
    }
  }
  return {
    ...item(id, kind[0].toUpperCase() + kind.slice(1), p, parts, "Furniture"),
    editable: true,
  };
}
