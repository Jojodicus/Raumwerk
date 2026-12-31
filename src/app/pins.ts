import { Vector3, type Camera } from "three";
import type { Note } from "../persistence/state";
import { el } from "./ui";

export function midpoint(n: Note) {
  const point = new Vector3(...n.start.world);
  return n.end ? point.lerp(new Vector3(...n.end.world), 0.5) : point;
}

// Move the labels when they overlap. Keep the leader dots at the captured points.
export function pinLayer(
  open: (n: Note) => void,
  resolved: (n: Note) => boolean,
) {
  const layer = el("pins");
  let previous: Note[] | undefined,
    active: Note | undefined,
    visible: Note[] = [];
  function rebuild(notes: Note[], draft?: Note) {
    previous = notes;
    active = draft;
    visible = draft ? [draft] : notes.filter((n) => !resolved(n));
    layer.replaceChildren(
      ...visible.map((n) => {
        const pin = document.createElement("button"),
          leader = document.createElement("i");
        pin.type = "button";
        pin.classList.toggle("active", !!draft);
        const index = notes.findIndex((record) => record.id === n.id);
        const number = index < 0 ? notes.length + 1 : index + 1;
        const label = n.end
          ? cm(
              new Vector3(...n.start.world).distanceTo(
                new Vector3(...n.end.world),
              ),
            )
          : String(number);
        pin.append(label, leader);
        pin.title = n.text || n.start.object;
        pin.setAttribute("aria-label", label + " · " + pin.title);
        pin.onclick = () => open(n);
        pin.disabled = !!draft;
        return pin;
      }),
    );
  }
  return (notes: Note[], camera: Camera, hide: boolean, draft?: Note) => {
    layer.hidden = hide || (!draft && !el("showPins").checked);
    if (layer.hidden) return;
    if (notes !== previous || draft !== active) rebuild(notes, draft);
    const used: { x: number; y: number }[] = [];
    visible.forEach((n, i) => {
      const p = midpoint(n).project(camera);
      const pin = layer.children[i] as HTMLButtonElement;
      const room = el("room").value;
      pin.hidden =
        Math.abs(p.z) > 1 ||
        Math.abs(p.x) > 1 ||
        Math.abs(p.y) > 1 ||
        !!(room && room !== n.start.room && !draft);
      if (pin.hidden) return;
      const x = ((p.x + 1) * innerWidth) / 2,
        y = ((1 - p.y) * innerHeight) / 2;
      const left = Math.max(42, Math.min(innerWidth - 42, x));
      let top = y < 165 ? y + 38 : y - 38;
      for (
        let j = 0;
        used.some((q) => Math.abs(q.x - left) < 88 && Math.abs(q.y - top) < 37);
        j++
      ) {
        top = y + (j % 2 ? -1 : 1) * 38 * (1 + Math.ceil(j / 2));
      }
      used.push({ x: left, y: top });
      pin.style.left = left + "px";
      pin.style.top = top + "px";
      const line = pin.firstElementChild as HTMLElement;
      line.style.height = Math.hypot(x - left, y - top) + "px";
      line.style.transform = "rotate(" + Math.atan2(left - x, y - top) + "rad)";
    });
  };
}
export const cm = (m: number) =>
  (m * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " cm";
