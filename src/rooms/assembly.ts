import { align, validate, type Pose, type Project } from "../core/model.ts";
import { project } from "#project";
export function assemble(...[a, b]: Project["rooms"]) {
  validate(a);
  const origin: Pose = { p: [0, 0, 0], yaw: 0 };
  const placed = [{ room: a, pose: origin }];
  if (b) {
    validate(b);
    if (a.id === b.id) throw Error("Duplicate room");
    placed.push({ room: b, pose: align(a.ports[0], b.ports[0]) });
  }
  return placed;
}
export const apartment = assemble(...project.rooms);
// Two rooms share a single dividing plane through their opening.
export function roomAt(x: number, z: number) {
  if (apartment.length === 1) return apartment[0].room.name;
  const port = apartment[0].room.ports[0];
  const beyond =
    (x - port.p[0]) * Math.sin(port.yaw) + (z - port.p[2]) * Math.cos(port.yaw);
  return apartment[beyond > 0 ? 1 : 0].room.name;
}
