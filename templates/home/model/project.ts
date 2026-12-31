import type { Measure, Project, Room } from "../../../src/core/model.ts";
import {
  ceiling,
  floor,
  wall,
  wallRun,
  windowParts,
  item,
} from "../../../src/components/kit.ts";
// Placeholder sizes. Replace them with your measurements in metres and set
// source, confirmed, uncertainty and file for each.
const measures: Measure[] = Object.entries({
  width: 4,
  depth: 3,
  height: 2.5,
  thickness: 0.2,
}).map(([id, value]) => ({
  id,
  value,
  source: "assumption",
  confirmed: false,
  uncertainty: 1,
}));
const get = (id: string) => measures.find((m) => m.id === id)!.value;
function room(): Room {
  const w = get("width"),
    d = get("depth"),
    h = get("height"),
    t = get("thickness"),
    right = Math.PI / 2;
  return {
    id: "room",
    name: "My room",
    origin: "Rear left finished floor corner. X right, Z towards the viewer",
    measures,
    references: [],
    unknowns: ["All sizes are placeholders"],
    ports: [],
    links: [],
    items: [
      floor(w, d),
      ceiling(w, d, h),
      wall(
        "rear",
        [0, 0, -t / 2],
        0,
        [0, 0, -1],
        w,
        h,
        t,
        wallRun(w, h, t, [{ from: 1.2, to: 2.8, sill: 0.9, top: 2.2 }]),
      ),
      item("window", "Window", [2, 0.9, -t / 2], windowParts(1.6, 1.3)),
      wall("front", [w / 2, 0, d + t / 2], 0, [0, 0, 1], w, h, t),
      wall("left", [-t / 2, 0, d / 2], right, [-1, 0, 0], d, h, t),
      wall("right", [w + t / 2, 0, d / 2], right, [1, 0, 0], d, h, t),
    ],
  };
}
export const project: Project = {
  title: "My home",
  badge: "PRIVATE",
  // Change this when you add another project, so saved layouts stay separate.
  storage: "raumwerk-v1-home",
  // Add rooms with matching ports. Name the partner in one: to: "room/port".
  rooms: [room()],
  start: { x: get("width") / 2, z: get("depth") - 0.6, yaw: 0 },
  focus: { x: get("width") / 2, z: get("depth") / 2 },
};
