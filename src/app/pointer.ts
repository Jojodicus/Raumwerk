import * as T from "three";
import { canEdit, type Item } from "../core/model";
import { picking, type Entity } from "../rendering/entities";
import type { Anchor } from "../persistence/state";
import { anchor } from "./notes";
import type { Cameras } from "./camera";
import type { Layouts } from "./layouts";
import type { Gaze } from "./gaze";
import type { Walker } from "./walk";
import { structural, type Objects } from "./objects";
import { cm, line, project } from "./overlay";
import { el, wake, make } from "./ui";
import { crowded, overhead } from "./lamps";
export type Tool = "measure" | "pin" | undefined;
// Every gesture on the canvas. The rules are the same in all views: click to
// select or use, drag the selection to move it, drag anything else to look.
const rug = (item: Item) => item.parts.some((b) => b.surface === "rug");
export function pointer(
  canvas: HTMLCanvasElement,
  list: Entity[],
  eye: Cameras,
  plan: Layouts,
  things: Objects,
  walk: Walker,
  gaze: Gaze,
  act: {
    pin: (a: Anchor) => void;
    keep: (a: Anchor, b: Anchor) => void;
    leave: () => void;
    stepped: () => void;
    dropped: () => void;
    visit: (x: number, z: number) => void;
    toggle: (e: Entity) => void;
    hint: () => void;
    // A note or menu is open that a click outside closes.
    open: () => boolean;
  },
) {
  const ray = new T.Raycaster();
  ray.layers.enable(picking);
  const meshes = (e: Entity) =>
    e.parts.map((p) => p.mesh).filter((mesh) => mesh.visible);
  const box = new T.Box3();
  // Whole things first. Few of them are anywhere near the ray.
  const crossed = () =>
    list.filter(
      (e) =>
        e.g.visible &&
        ray.ray.intersectsBox(
          box.copy(e.bounds).applyMatrix4(e.g.matrixWorld).expandByScalar(0.01),
        ),
    );
  function cast(x: number, y: number) {
    const camera = eye.current();
    camera.updateMatrixWorld();
    ray.setFromCamera(new T.Vector2(x, y), camera);
  }
  const pointed = { x: 0, y: 0 };
  // A captured mouse aims at the middle.
  const middle = () => ({ clientX: innerWidth / 2, clientY: innerHeight / 2 });
  const aimAt = (at: { clientX: number; clientY: number }) => {
    const ev = gaze.held ? middle() : at;
    pointed.x = ev.clientX;
    pointed.y = ev.clientY;
    cast((ev.clientX / innerWidth) * 2 - 1, 1 - (ev.clientY / innerHeight) * 2);
  };
  function pick() {
    const hits = ray.intersectObjects(crossed().flatMap(meshes), false);
    const at = (hit?: T.Intersection) => {
      const e = hit && list.find((o) => o.id === hit.object.name);
      return {
        hit,
        e,
        // Drawers, leaves and seats belong to the piece they are part of.
        whole: e?.owner ? list.find((o) => o.id === e.owner) : e,
      };
    };
    // Everything under the pointer. On the plan, lamps come after furniture and
    // rugs last.
    const wholes = new Map<Entity, Entity>();
    for (const { e, whole } of hits.map(at))
      if (e && whole && !structural(whole) && !wholes.has(whole))
        wholes.set(whole, e);
    const rank = ({ item }: Entity) =>
      rug(item) ? 2 : item.layer === "Lighting" ? 1 : 0;
    const under =
      eye.view === "top"
        ? [...wholes.keys()].sort((a, b) => rank(a) - rank(b))
        : [];
    const first = at(hits[0]);
    // Lamps have a small symbol on the plan, which wins over what is below.
    const lamp =
      eye.view === "top" &&
      !tool &&
      eye.scale > crowded &&
      !!hits[0] &&
      list.find((e) => {
        if (!e.g.visible || !overhead(e)) return false;
        const p = project(e.g.position, eye.current());
        return !!p && Math.hypot(p.x - pointed.x, p.y - pointed.y) < 10;
      });
    if (lamp)
      return {
        hit: { ...hits[0], point: hits[0].point.clone().setY(0) },
        e: lamp,
        whole: lamp,
        under: [lamp, ...under],
      };
    if (!under.length || usable(first.e)) return { ...first, under };
    return { hit: hits[0], e: wholes.get(under[0]), whole: under[0], under };
  }
  type Pick = ReturnType<typeof pick>;
  // Doors, switches and other built-in things react at once.
  const usable = (e?: Entity) =>
    !!e?.item.action && !canEdit(e.item) && !e.owner;
  // Someone walking steps on rugs.
  const choosable = (e?: Entity): e is Entity =>
    !!e && !structural(e) && !(eye.inside && rug(e.item));
  // A visible place to stand.
  const ground = ({ hit, e }: Pick) =>
    hit &&
    e &&
    (/^floor|threshold/.test(e.item.id) || rug(e.item)) &&
    hit.point.y < 0.3
      ? hit.point
      : undefined;
  let tool: Tool,
    first: Anchor | undefined,
    result: { a: Anchor; b: Anchor } | undefined,
    live: T.Vector3 | undefined,
    hovered: Entity | undefined,
    spot: T.Vector3 | undefined;
  function clear() {
    first = undefined;
    result = undefined;
    live = undefined;
    el("measured").hidden = true;
  }
  function use(next: Tool) {
    clear();
    tool = tool === next ? undefined : next;
    if (tool) {
      act.leave();
      things.select();
    }
    el("measure").setAttribute("aria-pressed", String(tool === "measure"));
    el("pin").setAttribute("aria-pressed", String(tool === "pin"));
    canvas.style.cursor = tool ? "crosshair" : "";
    hovered = undefined;
    act.hint();
    wake();
    // From the keyboard, tools aim at the middle until steered.
    steered = false;
    if (!tool || !document.body.classList.contains("keyboard")) return;
    canvas.focus();
    steer(0, 0);
  }
  function steer(x: number, y: number) {
    if (!steered) aimed = { x: innerWidth / 2, y: innerHeight / 2 };
    steered = true;
    aimed.x = T.MathUtils.clamp(aimed.x + x, 0, innerWidth);
    aimed.y = T.MathUtils.clamp(aimed.y + y, 0, innerHeight);
    wake();
  }
  // Nothing to point at there.
  const miss = (ev: MouseEvent) => {
    const mark = make("i", { className: "miss" });
    mark.style.left = ev.clientX + "px";
    mark.style.top = ev.clientY + "px";
    mark.onanimationend = () => mark.remove();
    document.body.append(mark);
  };
  const down = new T.Vector2();
  let aimed = { x: 0, y: 0 },
    steered = false;
  let lately: Tool;
  let paces = 0,
    closing = false,
    pressed = false,
    travelled = false,
    last = { x: 0, y: 0 };
  let drag:
    | {
        entity: Entity;
        plane: T.Plane;
        start: T.Vector3;
        from: ReturnType<Objects["grab"]>;
        id: number;
      }
    | undefined;
  function cancel() {
    const held = !!drag;
    drag = undefined;
    if (held) {
      things.dragging = false;
      plan.look();
    }
    return held;
  }
  // The end of a measurement. The plan is flat, and a line that runs up along
  // the first point is a height.
  function measure(hit: T.Intersection, e: Entity, snap: boolean) {
    const plain = anchor(hit, e, eye.current(), snap);
    if (!first) return plain;
    const [x, y, z] = first.world,
      at = new T.Vector3(...plain.world);
    if (eye.view === "top") at.y = y;
    else if (snap && Math.abs(at.y - y) > 0.3) {
      const up = new T.Vector3(x, 0, z),
        near = new T.Vector3();
      ray.ray.distanceSqToSegment(up, up.clone().setY(6), undefined, near);
      const camera = eye.current(),
        a = project(near, camera),
        b = project(hit.point, camera);
      if (a && b && Math.hypot(a.x - b.x, a.y - b.y) < 16) at.copy(near);
    }
    return at.distanceTo(new T.Vector3(...plain.world)) < 1e-6
      ? plain
      : anchor({ ...hit, point: at }, e, eye.current(), false);
  }
  function hover(ev: { clientX: number; clientY: number; altKey: boolean }) {
    aimAt(ev);
    const found = pick();
    const { hit, e, whole } = found;
    spot = undefined;
    if (tool) {
      const pinning = tool === "pin";
      hovered = pinning && whole && !structural(whole) ? whole : undefined;
      live =
        hit && e
          ? new T.Vector3(
              ...(pinning
                ? anchor(hit, e, eye.current(), false)
                : measure(hit, e, !ev.altKey)
              ).world,
            )
          : undefined;
      return;
    }
    hovered = usable(e) ? e : choosable(whole) ? whole : undefined;
    if (eye.inside && !hovered && !gaze.on && !things.selected && !act.open())
      spot = ground(found)?.clone();
    canvas.style.cursor =
      whole &&
      canEdit(whole.item) &&
      (whole === things.selected || (eye.view === "top" && hovered === whole))
        ? "move"
        : hovered || spot
          ? "pointer"
          : eye.inside
            ? "grab"
            : "";
  }
  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      if (!ev.isPrimary) {
        cancel();
        travelled = true;
        return;
      }
      if (ev.button !== 0) return;
      eye.land();
      (document.activeElement as HTMLElement | null)?.blur();
      closing = !!things.selected || act.open();
      travelled = false;
      if (gaze.held) return;
      pressed = true;
      down.set(ev.clientX, ev.clientY);
      last = { x: ev.clientX, y: ev.clientY };
      if (eye.view === "walk") canvas.setPointerCapture(ev.pointerId);
      if (tool) return;
      aimAt(ev);
      const { hit, whole: front, under } = pick();
      const whole = under.find((e) => e === things.selected) ?? front;
      // On the plan a mouse drags whatever is highlighted. Elsewhere, and with
      // a finger, only the selection moves, so that looking around is safe.
      const direct =
        eye.view === "top" &&
        ev.pointerType === "mouse" &&
        whole &&
        !rug(whole.item);
      if (
        !hit ||
        !whole ||
        (whole !== things.selected && !direct) ||
        !canEdit(whole.item)
      )
        return;
      // Keeps the camera controls from starting.
      ev.stopImmediatePropagation();
      canvas.setPointerCapture(ev.pointerId);
      // Near eye level a horizontal plane would exaggerate every movement.
      const height = Math.min(
        hit.point.y,
        eye.current().position.y - (eye.view === "walk" ? 0.6 : 0),
      );
      const plane = new T.Plane(new T.Vector3(0, 1, 0), -height);
      const start = ray.ray.intersectPlane(plane, new T.Vector3());
      if (start)
        drag = {
          entity: whole,
          plane,
          start,
          from: things.grab(whole),
          id: ev.pointerId,
        };
    },
    true,
  );
  // Marks above the scene take only the main button. Moving and zooming the
  // view goes on below them.
  const mark = (ev: Event) =>
    ev.target instanceof Element &&
    ev.target.closest("#pins, #gaps, #spin, #you");
  const through = { capture: true, passive: false };
  addEventListener(
    "pointerdown",
    (ev) => {
      if (ev.button === 0 || !mark(ev)) return;
      ev.stopImmediatePropagation();
      canvas.dispatchEvent(new PointerEvent(ev.type, ev));
    },
    through,
  );
  addEventListener(
    "wheel",
    (ev) => {
      if (!mark(ev)) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      canvas.dispatchEvent(new WheelEvent(ev.type, ev));
    },
    through,
  );
  addEventListener("contextmenu", (ev) => mark(ev) && ev.preventDefault());
  canvas.addEventListener("pointermove", (ev) => {
    if (!ev.isPrimary) return;
    steered = false;
    if (gaze.held) {
      pressed = false;
      // The view follows the mouse.
      if (eye.inside) walk.look(-ev.movementX, -ev.movementY);
      return;
    }
    if (
      pressed &&
      down.distanceTo(new T.Vector2(ev.clientX, ev.clientY)) >
        (ev.pointerType === "mouse" ? 4 : 9)
    )
      travelled = true;
    if (drag) {
      if (!travelled || drag.id !== ev.pointerId) return;
      aimAt(ev);
      const point = ray.ray.intersectPlane(drag.plane, new T.Vector3());
      if (!point || point.distanceTo(drag.start) > 20) return;
      if (things.selected !== drag.entity) things.select(drag.entity);
      things.dragging = true;
      canvas.style.cursor = "grabbing";
      const by = point.sub(drag.start);
      plan.try(
        drag.entity,
        things.moved(drag.entity, drag.from, [by.x, by.z], !ev.altKey),
      );
      return;
    }
    if (pressed && eye.inside) {
      walk.look(ev.clientX - last.x, ev.clientY - last.y);
      last = { x: ev.clientX, y: ev.clientY };
      if (travelled) canvas.style.cursor = "grabbing";
      spot = undefined;
      return;
    }
    if (!pressed && ev.pointerType === "mouse") hover(ev);
  });
  canvas.addEventListener("pointerleave", () => {
    hovered = undefined;
    spot = undefined;
  });
  canvas.addEventListener("pointercancel", () => {
    pressed = false;
    cancel();
  });
  canvas.addEventListener("pointerup", (ev) => {
    if (!ev.isPrimary) return;
    pressed = false;
    if (!drag || drag.id !== ev.pointerId) return;
    const { entity, from } = drag;
    const next = things.dragging
      ? plan.shown.variants[plan.shown.active].edits[entity.id]
      : undefined;
    drag = undefined;
    things.dragging = false;
    canvas.style.cursor = "move";
    if (next && next.p.some((n, k) => Math.abs(n - from.p[k]) > 0.0005))
      plan.place(entity, { p: next.p });
    else plan.look();
    act.dropped();
  });
  canvas.addEventListener("click", (ev) => {
    if (travelled) return;
    // The second half of a double click only counts on bare floor.
    if (ev.detail > 1 && !paces && tool === lately) return;
    const before = paces;
    paces = 0;
    queueMicrotask(() => (lately = tool));
    aimAt(ev);
    const found = pick();
    const { hit, e, whole } = found;
    if (tool && !hit)
      return miss(gaze.held ? new MouseEvent("click", middle()) : ev);
    if (tool === "pin") {
      if (!hit || !e) return;
      use(undefined);
      act.pin(anchor(hit, e, eye.current(), false));
      return;
    }
    if (tool === "measure") {
      if (!hit || !e) return;
      const a = measure(hit, e, !ev.altKey);
      if (first) {
        result = { a: first, b: a };
        first = undefined;
        live = undefined;
      } else {
        clear();
        first = a;
      }
      act.hint();
      wake();
      return;
    }
    act.leave();
    if (usable(e)) {
      act.toggle(e!);
      return;
    }
    if (choosable(whole)) {
      // Another click on the plan reaches what is below. After the last piece,
      // and in the other views, it lets go.
      const at = things.selected ? found.under.indexOf(things.selected) : -1;
      const next = at < 0 ? undefined : found.under[at + 1];
      const again =
        at < 0 ? things.holds(whole, e) : at === found.under.length - 1;
      if (again) things.select();
      else things.select(next ?? whole, next ? undefined : e);
      act.hint();
      return;
    }
    const at = ground(found);
    // Clicking away only lets go. So does the click that captures the mouse.
    if (eye.inside && at && !closing && !gaze.on && walk.goTo(at.x, at.z))
      act.stepped();
    if (at) paces = before + 1;
    things.select();
    void gaze.hold();
    act.hint();
  });
  canvas.addEventListener("dblclick", (ev) => {
    // Both clicks have to be on bare floor, not on a note or a measurement.
    if (eye.view === "walk" || paces < 2) return;
    paces = 0;
    aimAt(ev);
    const at = ground(pick());
    if (at) act.visit(at.x, at.z);
  });
  canvas.addEventListener(
    "wheel",
    (ev) => {
      if (!eye.inside) return;
      ev.preventDefault();
      // Sideways swipes on a trackpad are not steps.
      if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
      walk.roll(-ev.deltaY * (ev.deltaMode ? 0.12 : 0.006));
    },
    { passive: false },
  );
  el("measure").onclick = () => use("measure");
  el("pin").onclick = () => use("pin");
  el("keep").onclick = () => {
    const kept = result!;
    use(undefined);
    act.keep(kept.a, kept.b);
  };
  things.aim((ev) => {
    const e = things.selected;
    if (!e) return;
    aimAt(ev);
    const point = ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), -e.g.position.y),
      new T.Vector3(),
    );
    return point
      ? Math.atan2(point.x - e.g.position.x, point.z - e.g.position.z)
      : undefined;
  });
  // Small switches and handles count when the centre is just beside them.
  const aim = [
    [0, 0],
    ...[0.05, 0.1].flatMap((r) =>
      Array.from({ length: 6 }, (_, i) => [
        r * Math.cos((i * Math.PI) / 3),
        r * Math.sin((i * Math.PI) / 3),
      ]),
    ),
  ];
  return {
    use,
    cancel,
    // What was under the pointer before it was captured or freed.
    forget() {
      hovered = undefined;
      spot = undefined;
      canvas.style.cursor = tool ? "crosshair" : "";
    },
    // The keyboard moves the point a tool aims at.
    steer,
    press() {
      travelled = false;
      canvas.dispatchEvent(
        new MouseEvent("click", {
          clientX: aimed.x,
          clientY: aimed.y,
          detail: 1,
        }),
      );
    },
    get tool() {
      return tool;
    },
    get hovered() {
      return hovered;
    },
    get spot() {
      return spot;
    },
    // Floor below a screen position, for dropping the walker.
    floorAt(x: number, y: number) {
      aimAt({ clientX: x, clientY: y });
      return ray.ray.intersectPlane(
        new T.Plane(new T.Vector3(0, 1, 0), 0),
        new T.Vector3(),
      );
    },
    // The closest thing to use in the middle of the walking view.
    reachable() {
      const from = eye.current().position;
      const close = list.filter(
        (e) =>
          e.item.action &&
          e.g.visible &&
          box
            .copy(e.bounds)
            .applyMatrix4(e.g.matrixWorld)
            .distanceToPoint(from) <= 2.4,
      );
      for (const [x, y] of aim) {
        cast(x / (innerWidth / innerHeight), y);
        if (!close.some((e) => ray.intersectObjects(meshes(e), false).length))
          continue;
        const { hit, e } = pick();
        if (hit && hit.distance <= 2.4 && e?.item.action) return e;
      }
    },
    paint(camera: T.Camera, visible: (p: T.Vector3) => boolean) {
      // The view may have turned below the point.
      if (gaze.held) hover({ ...middle(), altKey: false });
      else if (tool && steered)
        hover({ clientX: aimed.x, clientY: aimed.y, altKey: false });
      const aim = el("aim"),
        spot =
          (tool && live && project(live, camera)) ||
          (tool && steered ? aimed : undefined);
      el("sight").hidden = !gaze.held || !!spot;
      aim.hidden = !spot;
      aim.classList.toggle("off", !live);
      aim.classList.toggle("pinning", tool === "pin");
      if (spot) aim.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
      const world = (a: Anchor) => new T.Vector3(...a.world);
      const a = result ? world(result.a) : first && world(first),
        b = result ? world(result.b) : live;
      const plain =
        tool !== "measure" || (!!a && !!b && !visible(a) && !visible(b));
      const at = plain ? line("measure:0") : line("measure:0", camera, a, b);
      line("leg:0");
      line("leg:1");
      const box = el("measured");
      box.hidden = !at;
      if (!at || !a || !b) return;
      el("distance").textContent = cm(a.distanceTo(b));
      const level = Math.hypot(a.x - b.x, a.z - b.z),
        rise = Math.abs(a.y - b.y);
      const slanted = level > 0.01 && rise > 0.01;
      el("parts").hidden = !slanted;
      el("parts").textContent = `↔ ${cm(level)}  ↕ ${cm(rise)}`;
      if (slanted) {
        const corner = new T.Vector3(b.x, a.y, b.z);
        line("leg:0", camera, a, corner);
        line("leg:1", camera, corner, b);
      }
      el("keep").hidden = !result;
      box.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, calc(-100% - 12px))`;
    },
  };
}
