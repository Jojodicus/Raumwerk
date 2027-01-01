import * as T from "three";
import { apartment, away, floors } from "../rooms/assembly";
import { canEdit } from "../core/model";
import { area } from "../core/outline";
import { reach, type Flat } from "../core/space";
import type { Entity } from "../rendering/entities";
import { el, make } from "./ui";
import { project } from "./overlay";
const level = /^(floor|ceiling|slope)/;
// Moved pieces belong to the room they stand in, with everything they carry.
export function roomOf(e: Entity, list: Entity[]): string {
  if (!e.owner && !canEdit(e.item)) return e.room.id;
  const whole = (e.owner && list.find((o) => o.id === e.owner)) || e;
  if (!canEdit(whole.item)) return whole.room.id;
  const { x, z } = whole.g.position;
  return roomIdAt(x, z) ?? whole.room.id;
}
const axes: Flat[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
const svg = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string>,
) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  return node;
};
export const floorOf = (id: string) => floors.find((f) => f.room.id === id)!;
export const roomIdAt = (x: number, z: number) =>
  floors.find((f) => away(f, x, z) === 0)?.room.id;
// Corners of a room, or of the whole home, up to a wall height.
export function volume(id?: string) {
  const points = floors
    .filter((f) => !id || f.room.id === id)
    .flatMap((f) => f.outlines.flat());
  const [xs, zs] = [0, 1].map((k) => points.map((p) => p[k]));
  const wall = 0.3;
  return [Math.min(...xs) - wall, Math.max(...xs) + wall].flatMap((x) =>
    [Math.min(...zs) - wall, Math.max(...zs) + wall].flatMap((z) => [
      new T.Vector3(x, 0, z),
      new T.Vector3(x, 2.3, z),
    ]),
  );
}
// Room buttons, floor highlights, names on the plan and the walking map.
export function navigator(
  scene: T.Scene,
  list: Entity[],
  choose: (id: string) => void,
  jump: (x: number, z: number) => void,
) {
  const glow = new T.Group();
  scene.add(glow);
  const material = new T.MeshBasicMaterial({
    color: "#1f8f68",
    transparent: true,
    opacity: 0.34,
    depthTest: false,
    side: T.DoubleSide,
    toneMapped: false,
  });
  for (const { room, outlines } of floors) {
    const shape = new T.Group();
    shape.name = room.id;
    shape.visible = false;
    for (const o of outlines) {
      const mesh = new T.Mesh(
        new T.ShapeGeometry(
          new T.Shape(o.map(([x, z]) => new T.Vector2(x, -z))),
        ),
        material,
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.02;
      mesh.renderOrder = 5;
      shape.add(mesh);
    }
    glow.add(shape);
  }
  let hovered: string | undefined;
  function highlight(id?: string) {
    if (hovered === id) return;
    hovered = id;
    for (const shape of glow.children) shape.visible = shape.name === id;
    for (const cell of map.children)
      cell.classList.toggle("hover", (cell as SVGElement).dataset.room === id);
  }
  const map = el<SVGSVGElement & HTMLElement>("map");
  const all = floors.flatMap((f) => f.outlines.flat());
  const [xs, zs] = [0, 1].map((k) => all.map((p) => p[k]));
  const [left, top] = [Math.min(...xs) - 0.3, Math.min(...zs) - 0.3];
  map.setAttribute(
    "viewBox",
    [left, top, Math.max(...xs) - left + 0.3, Math.max(...zs) - top + 0.3].join(
      " ",
    ),
  );
  for (const { room, outlines } of floors) {
    const cell = svg("g", { "data-room": room.id });
    const title = svg("title", {});
    title.textContent = room.name;
    cell.append(
      title,
      ...outlines.map((o) => svg("polygon", { points: o.join(" ") })),
    );
    map.append(cell);
  }
  const you = svg("g", { class: "you" });
  you.append(
    svg("path", { d: "M0 0 L-1.1 -1.9 A2.2 2.2 0 0 1 1.1 -1.9 Z" }),
    svg("circle", { r: "0.32" }),
  );
  map.append(you);
  map.onclick = (ev) => {
    const at = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
      map.getScreenCTM()!.inverse(),
    );
    jump(at.x, at.y);
  };
  // Footprints of all things, renewed when they move.
  const boxes = new Map<
    Entity,
    { key: string; box: T.Box3; near: Map<string, boolean> }
  >();
  function extent(e: Entity) {
    const { position, rotation, scale } = e.g,
      key = [...position, rotation.y, ...scale].join(),
      known = boxes.get(e);
    if (known?.key === key) return known;
    e.g.updateMatrixWorld();
    const box = e.bounds.clone().applyMatrix4(e.g.matrixWorld);
    const fresh = { key, box, near: new Map<string, boolean>() };
    boxes.set(e, fresh);
    return fresh;
  }
  // Walls between a room and its neighbours belong to only one of them.
  function borders(e: Entity, id: string) {
    if (e.item.layer !== "Architecture" || level.test(e.item.id)) return false;
    const { near, box } = extent(e);
    if (!near.has(id)) near.set(id, touches(box, id));
    return near.get(id)!;
  }
  const reaches = new Map(
    floors.map((f) => [
      f.room.id,
      new T.Box2()
        .setFromPoints(f.outlines.flat().map(([x, z]) => new T.Vector2(x, z)))
        .expandByScalar(0.12),
    ]),
  );
  function touches({ min, max }: T.Box3, id: string) {
    const floor = floorOf(id),
      { min: low, max: high } = reaches.get(id)!;
    if (max.x < low.x || min.x > high.x || max.z < low.y || min.z > high.y)
      return false;
    for (let x = min.x; ; x = Math.min(max.x, x + 0.25)) {
      for (let z = min.z; ; z = Math.min(max.z, z + 0.25)) {
        if (away(floor, x, z) < 0.12) return true;
        if (z === max.z) break;
      }
      if (x === max.x) return false;
    }
  }
  // Flat things with the end of the floor between them and the viewer.
  function fronts(e: Entity, viewer: T.Vector3, id: string) {
    if (level.test(e.item.id)) return false;
    const { near, box } = extent(e),
      side = (["x", "z"] as const).map((k) =>
        Math.sign(viewer[k] - (box.min[k] + box.max[k]) / 2),
      ),
      key = [id, ...side].join();
    if (!near.has(key)) near.set(key, faces(e, box, viewer, id));
    return near.get(key)!;
  }
  function faces(
    e: Entity,
    { min, max }: T.Box3,
    viewer: T.Vector3,
    id: string,
  ) {
    const outside = (x: number, z: number) =>
      id ? away(floorOf(id), x, z) > 0.02 : !roomIdAt(x, z);
    return (["x", "z"] as const).some((axis) => {
      const half = (max[axis] - min[axis]) / 2;
      if (half > (e.item.layer === "Architecture" ? 0.3 : 0.12)) return false;
      const at = { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2 };
      const side = Math.sign(viewer[axis] - at[axis]);
      const near = { ...at },
        far = { ...at };
      // Without a chosen room only the walls around the home open.
      near[axis] += side * (half + (id ? 0.12 : 0.6));
      far[axis] -= side * (half + 0.35);
      return outside(near.x, near.z) && !outside(far.x, far.z);
    });
  }
  const middles = new Map(
    floors.map((f) => {
      const box = new T.Box2().setFromPoints(
        f.outlines.flat().map(([x, z]) => new T.Vector2(x, z)),
      );
      return [f.room.id, box.getCenter(new T.Vector2())];
    }),
  );
  const chips = new Map<string, HTMLButtonElement>();
  for (const [id, name] of [
    ["", apartment.length > 1 ? "All rooms" : "Overview"],
    ...apartment.map(({ room }) => [room.id, room.name]),
  ]) {
    const chip = make("button", {
      type: "button",
      textContent: name,
      onclick: () => choose(id),
      // Not when the bar scrolls below a resting pointer.
      onpointermove: () => highlight(id || undefined),
      onpointerleave: () => highlight(),
    });
    chip.dataset.room = id;
    chips.set(id, chip);
    el("rooms").append(chip);
  }
  let shown: string | undefined;
  // Names stand on the emptiest spot of their room.
  const labels = floors.map((f) => {
    const size = area(f.outlines);
    const node = make(
      "div",
      {},
      make("b", { textContent: f.room.name }),
      make("span", {
        textContent:
          size.toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " m²",
      }),
    );
    el("names").append(node);
    return { ...f, node, at: new T.Vector3() };
  });
  return {
    // A chosen room is shown alone, with the walls around it. Walls towards the
    // viewer open together with what hangs on them.
    shows: (e: Entity, id: string) =>
      roomOf(e, list) === id || (!canEdit(e.item) && borders(e, id)),
    fronts,
    highlight,
    mark(id: string) {
      if (id === shown) return;
      shown = id;
      for (const [key, chip] of chips)
        chip.setAttribute("aria-pressed", String(key === id));
      for (const cell of map.children)
        cell.classList.toggle("here", (cell as SVGElement).dataset.room === id);
      const chip = chips.get(id)!,
        bar = el("rooms");
      bar.scrollTo({
        left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2,
        behavior: "smooth",
      });
    },
    // Finds free floor for the names after furniture moved.
    arrange(scale: number) {
      // Half the size of a label in metres.
      const wide = 44 / scale,
        tall = 19 / scale;
      const taken = list
        .filter(
          (e) =>
            e.item.layer !== "Architecture" &&
            !e.g.userData.transient &&
            e.parts.some(({ b }) => b.surface !== "rug"),
        )
        .map((e) => e.bounds.clone().applyMatrix4(e.g.matrixWorld));
      for (const { room, outlines, at, node } of labels) {
        const points = outlines.flat();
        const [u, w] = [0, 1].map((k) => points.map((p) => p[k]));
        const box = new T.Box3(
            new T.Vector3(Math.min(...u), -100, Math.min(...w)),
            new T.Vector3(Math.max(...u), 100, Math.max(...w)),
          ).expandByVector(new T.Vector3(wide + 0.15, 0, tall + 0.15)),
          near = taken.filter((b) => b.intersectsBox(box)),
          floor = floorOf(room.id),
          middle = middles.get(room.id)!;
        let most = -Infinity;
        for (let x = Math.min(...u) + 0.2; x < Math.max(...u); x += 0.2)
          for (let z = Math.min(...w) + 0.2; z < Math.max(...w); z += 0.2) {
            if (away(floor, x, z) > 0) continue;
            // Room for the text on both sides, then above and below.
            const [right, down, left, up] = axes.map(
              (d) => reach(outlines, [x, z], d) || 0,
            );
            const wall =
              Math.min(1.15, left / wide, right / wide) +
              Math.min(1.15, up / tall, down / tall);
            const free = Math.min(
              0.15,
              ...near.map((b) =>
                Math.max(
                  b.min.x - x - wide,
                  x - b.max.x - wide,
                  b.min.z - z - tall,
                  z - b.max.z - tall,
                ),
              ),
            );
            const score =
              wall * 6 +
              Math.max(-0.5, free) * 4 -
              Math.hypot(x - middle.x, z - middle.y);
            if (score <= most) continue;
            most = score;
            at.set(x, 0, z);
            // The area gives way first.
            node.classList.toggle("tight", Math.min(up, down) < tall);
            node.classList.toggle("narrow", Math.min(left, right) < wide);
          }
      }
    },
    paint(camera: T.Camera, names: boolean, focused: string, inside: boolean) {
      el("names").hidden = !names;
      if (names)
        for (const { room, node, at } of labels) {
          const p = project(at, camera);
          node.hidden = !p || (!!focused && focused !== room.id);
          if (p)
            node.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
        }
      if (inside) {
        const { x, z } = camera.position,
          { y } = camera.rotation;
        you.setAttribute(
          "transform",
          `translate(${x} ${z}) rotate(${(-y * 180) / Math.PI})`,
        );
        // A doorway belongs to no room. The last one stays marked.
        const near = () =>
          floors.reduce((a, b) => (away(b, x, z) < away(a, x, z) ? b : a)).room
            .id;
        this.mark(roomIdAt(x, z) ?? (shown || near()));
      } else this.mark(focused);
    },
  };
}
