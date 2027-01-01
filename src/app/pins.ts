import { Vector3, type Camera } from "three";
import type { Note } from "../persistence/state";
import { cm, project } from "./overlay";
import { land } from "./motion";
import { el, make } from "./ui";
export const length = (n: Note) =>
  n.end
    ? new Vector3(...n.start.world).distanceTo(new Vector3(...n.end.world))
    : 0;
export function midpoint(n: Note) {
  const point = new Vector3(...n.start.world);
  return n.end ? point.lerp(new Vector3(...n.end.world), 0.5) : point;
}
// Move the labels when they overlap. Keep the leader dots at the captured points.
export function pinLayer(open: (n: Note) => void) {
  const layer = el("pins");
  let previous = "",
    known: Set<string> | undefined;
  return (
    notes: { note: Note; number: number; state: string }[],
    camera: Camera,
    active: string | undefined,
    reachable: (p: Vector3) => boolean,
  ) => {
    const key = JSON.stringify([
      active,
      notes.map(({ note, number, state }) => [
        note.id,
        note.text,
        note.start.world,
        number,
        state,
      ]),
    ]);
    if (key !== previous) {
      previous = key;
      layer.replaceChildren(
        ...notes.map(({ note, number, state }) => {
          const label = note.end ? cm(length(note)) : String(number);
          const pin = make(
            "button",
            {
              type: "button",
              title: note.text || "Note",
              className: state + (note.id === active ? " active" : ""),
              onclick: () => open(note),
            },
            label,
            make("i"),
          );
          pin.setAttribute("aria-label", `Note ${label}: ${note.text}`);
          return pin;
        }),
      );
      // Only what was just written.
      notes.forEach(({ note }, i) => {
        if (known && note.id === active && !known.has(note.id))
          land(layer.children[i]);
      });
      known = new Set([...(known ?? []), ...notes.map((n) => n.note.id)]);
    }
    const used: { x: number; y: number }[] = [];
    notes.forEach(({ note }, i) => {
      const point = midpoint(note),
        pin = layer.children[i] as HTMLElement,
        p = project(point, camera);
      pin.hidden =
        !p ||
        p.x < 0 ||
        p.y < 0 ||
        p.x > innerWidth ||
        p.y > innerHeight ||
        (note.id !== active && !reachable(point));
      if (pin.hidden || !p) return;
      const left = Math.max(30, Math.min(innerWidth - 30, p.x));
      let top = p.y - 36;
      for (
        let j = 0;
        used.some((q) => Math.abs(q.x - left) < 40 && Math.abs(q.y - top) < 34);
        j++
      )
        top = p.y + (j % 2 ? -1 : 1) * 36 * (1 + Math.ceil(j / 2));
      used.push({ x: left, y: top });
      pin.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
      const leader = pin.lastElementChild as HTMLElement;
      leader.style.height = Math.hypot(p.x - left, p.y - top) + "px";
      leader.style.transform = `rotate(${Math.atan2(left - p.x, p.y - top)}rad)`;
    });
  };
}
