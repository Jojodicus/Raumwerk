import { home } from "../../../src/rooms/build.ts";
// A placeholder flat. Replace it with your rooms, in metres. Walls are named as
// on the plan, `at` runs from their left or top corner to the near edge. All
// fields: src/rooms/build.ts
export const project = home({
  title: "Placeholder home",
  storage: "raumwerk-v1-home",
  height: 2.5,
  rooms: [
    {
      id: "living",
      name: "Living room",
      width: 5,
      depth: 4,
      doors: [{ to: "hall", at: 1.3 }],
      windows: [{ wall: "left", width: 2 }],
      furniture: [
        { kind: "sofa", wall: "bottom", at: 1.2 },
        { kind: "coffee-table", x: 2.25, z: 2.5 },
        { kind: "tv", wall: "top", at: 1.45 },
        { kind: "rug", x: 2.25, z: 2.3 },
        { kind: "plant", x: 0.4, z: 3.5 },
      ],
    },
    {
      id: "hall",
      name: "Hall",
      width: 1.5,
      depth: 4,
      rightOf: "living",
      doors: [{ to: "bottom" }],
    },
    {
      id: "bedroom",
      name: "Bedroom",
      width: 3.6,
      depth: 4,
      rightOf: "hall",
      doors: [{ to: "hall", at: 2.8 }],
      windows: ["right"],
      furniture: [
        { kind: "bed", wall: "top" },
        { kind: "nightstand", wall: "top", at: 0.4 },
        { kind: "wardrobe", wall: "bottom", at: 1.9 },
      ],
    },
  ],
});
