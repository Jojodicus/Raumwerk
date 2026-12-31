import type { Project } from "../core/model.ts";
import { lounge, bedroom } from "./demo.ts";
// Default #project. Private mode substitutes references/<name>/model.
export const project: Project = {
  title: "Demo",
  badge: "DEMO",
  storage: "raumwerk-v1",
  rooms: [lounge(), bedroom()],
  start: { x: 2.95, z: 2, yaw: -Math.PI / 2 },
  focus: { x: 4.1, z: 2 },
};
