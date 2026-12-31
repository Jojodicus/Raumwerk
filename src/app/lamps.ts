import type { Camera } from "three";
import type { Entity } from "../rendering/entities";
import { project } from "./overlay";
import { el, make } from "./ui";
export const overhead = (e: Entity) =>
  e.item.layer === "Lighting" &&
  e.light &&
  e.g.position.y + e.bounds.min.y > 1.4;
// Pixels per metre below which symbols would cover room names.
export const crowded = 45;
const nodes = new Map<Entity, HTMLElement>();
// Lamp symbols on the plan. Without a camera there are none.
export function symbols(
  list: Entity[],
  camera: Camera | undefined,
  selected?: Entity,
  hovered?: Entity,
) {
  el("lamps").hidden = !camera;
  if (!camera) return;
  for (const e of list) {
    if (!overhead(e)) continue;
    let node = nodes.get(e);
    if (!node) {
      nodes.set(e, (node = make("i")));
      el("lamps").append(node);
    }
    const p = e.g.visible && project(e.g.position, camera);
    node.hidden = !p;
    if (!p) continue;
    node.style.transform = `translate(${p.x}px, ${p.y}px)`;
    node.classList.toggle("lit", e.lit);
    node.classList.toggle("selected", e === selected);
    node.classList.toggle("hover", e === hovered);
  }
}
