import { align, validate, type Pose, type Room } from "../core/model.ts";
import { lounge, bedroom } from "./demo.ts";
export function assemble(a: Room, b: Room) {
  validate(a);
  validate(b);
  if (a.id === b.id) throw Error("Duplicate room");
  const origin: Pose = { p: [0, 0, 0], yaw: 0 };
  return [
    { room: a, pose: origin },
    { room: b, pose: align(a.ports[0], b.ports[0]) },
  ];
}
export const apartment = assemble(lounge(), bedroom());
// The demo has a single dividing plane through its shared opening.
export function roomAt(x: number, z: number) {
  const port = apartment[0].room.ports[0];
  const beyond =
    (x - port.p[0]) * Math.sin(port.yaw) + (z - port.p[2]) * Math.cos(port.yaw);
  return apartment[beyond > 0 ? 1 : 0].room.name;
}
