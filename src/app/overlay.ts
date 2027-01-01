import { Vector3, type Camera } from "three";
import { el } from "./ui";
export const cm = (m: number) =>
  (m * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " cm";
// Screen position of a point, or nothing when it is out of view.
export function project(point: Vector3, camera: Camera) {
  const p = point.clone().project(camera);
  if (Math.abs(p.z) > 1) return;
  return {
    x: ((p.x + 1) * innerWidth) / 2,
    y: ((1 - p.y) * innerHeight) / 2,
  };
}
// Puts a fixed element at a screen position. It also grows and shrinks there,
// so that it never slips away from the pointer while pressed.
export function place(node: HTMLElement, x: number, y: number, lift?: number) {
  const top = lift === undefined ? y : y - lift;
  node.style.transform = `translate(${x}px, ${top}px) translate(-50%, ${lift === undefined ? -50 : -100}%)`;
  node.style.transformOrigin = `${x}px ${top}px`;
}
// Crisp dimension lines above the canvas.
const lines = new Map<string, SVGLineElement>();
export function line(id: string, camera?: Camera, a?: Vector3, b?: Vector3) {
  let node = lines.get(id);
  const from = camera && a && project(a, camera),
    to = camera && b && project(b, camera);
  if (!from || !to) {
    node?.setAttribute("hidden", "");
    return;
  }
  if (!node) {
    node = document.createElementNS("http://www.w3.org/2000/svg", "line");
    node.dataset.line = id.split(":")[0];
    el("lines").append(node);
    lines.set(id, node);
  }
  node.removeAttribute("hidden");
  for (const [key, value] of Object.entries({
    x1: from.x,
    y1: from.y,
    x2: to.x,
    y2: to.y,
  }))
    node.setAttribute(key, value.toFixed(1));
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  // A point on the line, in pixels from its start.
  const at = (n: number) => ({
    x: from.x + ((to.x - from.x) * n) / (length || 1),
    y: from.y + ((to.y - from.y) * n) / (length || 1),
  });
  return { ...at(length / 2), length, at };
}
// Room around the scene that bars and panels leave.
export const sheet = () => innerWidth <= 760 || innerHeight <= 520;
const above = new WeakMap<HTMLElement, boolean>();
export const undock = (node: HTMLElement) => above.delete(node);
// Keeps a floating element next to its subject and inside the window. The first
// row stays where it is when more opens, and it never changes sides by itself.
export function dock(node: HTMLElement, points: { x: number; y: number }[]) {
  if (sheet()) {
    node.style.transform = node.style.transformOrigin = "";
    node.classList.remove("up");
    return;
  }
  const row = node.querySelector<HTMLElement>(":scope > .tools") ?? node;
  const spare = row.parentElement === node ? 150 : 0;
  const { offsetHeight: h, offsetWidth: w } = node,
    tall = row.offsetHeight + 8;
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const roof = innerWidth < 1240 ? 116 : 72,
    floor = innerHeight - 72;
  const top = Math.min(...ys) - 16,
    bottom = Math.max(...ys) + 16;
  let up = above.get(node);
  if (up === undefined || (up ? top - tall < roof : bottom + tall > floor)) {
    up =
      top - tall - spare >= roof ||
      (bottom + tall + spare > floor && top - roof > floor - bottom);
    above.set(node, up);
  }
  node.classList.toggle("up", up);
  const clamp = (n: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, n));
  const x = clamp(
      (Math.min(...xs) + Math.max(...xs) - row.offsetWidth) / 2,
      12,
      innerWidth - w - 12,
    ),
    y = clamp(up ? top - h : bottom, roof, Math.max(roof, floor - h));
  node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  node.style.transformOrigin = `calc(50% + ${Math.round(x)}px) calc(${up ? 100 : 0}% + ${Math.round(y)}px)`;
}
