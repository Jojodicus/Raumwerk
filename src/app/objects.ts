import * as T from "three";
import type { Kind } from "../components/catalog";
import { Lightbulb, createElement } from "lucide";
import { euros } from "../core/costs";
import { canEdit, type V } from "../core/model";
import {
  edge,
  gaps,
  settle,
  shift,
  turn,
  type Block,
  type Flat,
  vacancy,
} from "../core/space";
import { effective } from "../persistence/state";
import { apartment, away, floors } from "../rooms/assembly";
import type { Entity } from "../rendering/entities";
import type { physics } from "../physics/world";
import type { Layouts, Placement } from "./layouts";
import { cm, dock, line, project, undock } from "./overlay";
import { shake } from "./motion";
import { el, field, make, productName, say, toast, wake } from "./ui";
const finishes = {
  Oak: "#b78559",
  Walnut: "#704632",
  Charcoal: "#313638",
  Clay: "#b96747",
  Sage: "#526e65",
  Linen: "#ebe4d9",
};
const degrees = (n: number) => (((n % 360) + 540) % 360) - 180;
const quarter = Math.PI / 2;
// The color that covers most of a piece.
function tone(e: Entity) {
  const areas = new Map<string, number>();
  for (const { b } of e.parts) {
    const [x, y, z] = b.size;
    areas.set(b.color, (areas.get(b.color) ?? 0) + x * y + y * z + x * z);
  }
  return [...areas].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}
export const structural = (e: Entity) =>
  e.item.layer === "Architecture" && !e.item.action;
// The selected object: its bar, clearances, rotation and saved changes.
export function objects(
  plan: Layouts,
  list: Entity[],
  sim: Awaited<ReturnType<typeof physics>>,
  ask: (e: Entity) => void,
) {
  let selected: Entity | undefined,
    // The part that was clicked can move on its own, such as a drawer.
    part: Entity | undefined,
    obstacles: Block[] = [],
    measured: number[] = [],
    clash: Entity | undefined,
    bad = false,
    busy = false,
    corner = 0,
    nudged = false,
    seen = "";
  const bar = el("bar"),
    spin = el("spin");
  const family = (e: Entity) =>
    list.filter((o) => o === e || (o.owner && o.owner === e.id));
  const yawOf = (e: Entity) =>
    apartment.find((a) => a.room === e.room)!.pose.yaw;
  const now = (e: Entity) => effective(e.item, e.id, plan.state);
  function block(e: Entity): Block {
    const corners: Flat[] = [];
    let lo = Infinity,
      hi = -Infinity;
    for (const { g, bounds } of family(e)) {
      g.updateMatrixWorld();
      for (const x of [bounds.min.x, bounds.max.x])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const p = new T.Vector3(x, bounds.min.y, z).applyMatrix4(
            g.matrixWorld,
          );
          corners.push([p.x, p.z]);
          lo = Math.min(lo, p.y);
          hi = Math.max(hi, p.y + (bounds.max.y - bounds.min.y) * g.scale.y);
        }
    }
    return { corners, lo, hi };
  }
  // Upright solid boxes of everything else.
  function survey(e: Entity) {
    const own = new Set(family(e));
    obstacles = list
      .filter(
        (o) =>
          !own.has(o) &&
          !o.g.userData.transient &&
          !sim.hidden.has(o.id) &&
          !/^(floor|ceiling)/.test(o.item.id),
      )
      .flatMap((o) =>
        o.parts
          .filter(
            ({ b }) =>
              b.solid && (!b.shape || b.shape === "pot") && !b.turn && !b.tilt,
          )
          .map(({ mesh, b }) => {
            mesh.updateWorldMatrix(true, false);
            const [x, y, z] = b.size.map((n) => n / 2);
            const corners = [
              [-x, -z],
              [x, -z],
              [x, z],
              [-x, z],
            ].map(([u, v]) => {
              const p = new T.Vector3(u, 0, v).applyMatrix4(mesh.matrixWorld);
              return [p.x, p.z] as Flat;
            });
            const middle = mesh.getWorldPosition(new T.Vector3()).y,
              tall = y * o.g.scale.y;
            return { corners, lo: middle - tall, hi: middle + tall };
          }),
      );
  }
  function outlines(b: Block) {
    const [x, z] = [0, 1].map((k) => {
      const v = b.corners.map((c) => c[k]);
      return (Math.min(...v) + Math.max(...v)) / 2;
    });
    return floors.reduce((a, f) => (away(f, x, z) < away(a, x, z) ? f : a))
      .outlines;
  }
  const local = (e: Entity, [x, z]: Flat) => turn([x, z], -yawOf(e));
  // Placement after a move on the floor plane, given in world directions.
  function moved(
    e: Entity,
    from: { p: V; block: Block },
    by: Flat,
    snap: boolean,
  ): Placement {
    const target = shift(from.block, by);
    const fix = snap
      ? settle(target, obstacles, outlines(target), yawOf(e))
      : [0, 0];
    const [dx, dz] = local(e, [by[0] + fix[0], by[1] + fix[1]]);
    return { p: [from.p[0] + dx, from.p[1], from.p[2] + dz] };
  }
  // A room door that cannot open past these pieces.
  const low = (e: Entity) => e.bounds.max.y * e.g.scale.y < 0.03;
  function barred(pieces: Entity[]) {
    const solid = pieces.filter(
      (e) => !low(e) && e.g.position.y + e.bounds.min.y * e.g.scale.y < 2,
    );
    return list.find(
      (door) =>
        !door.owner &&
        door.way?.some((point) =>
          solid.some((e) => {
            const p = e.g.worldToLocal(point.clone().setY(e.g.position.y)),
              { min, max } = e.bounds;
            return p.x > min.x && p.x < max.x && p.z > min.z && p.z < max.z;
          }),
        ),
    );
  }
  function inspect() {
    if (!selected) return;
    const own = block(selected);
    measured = canEdit(selected.item)
      ? gaps(own, obstacles, outlines(own), yawOf(selected))
      : [];
    const touched = busy || plan.peeking || !!plan.variant.edits[selected.id];
    const relatives = family(selected);
    const hit =
      touched && canEdit(selected.item)
        ? sim.clash(
            relatives.flatMap((o) =>
              o.parts.flatMap(({ sync }) => (sync ? [sync.collider] : [])),
            ),
            new Set(relatives.map((o) => o.id)),
          )
        : undefined;
    clash = hit ? list.find((o) => o.id === hit) : undefined;
    const middle = selected.g.position,
      lost =
        touched &&
        floors.every((f) => away(f, middle.x, middle.z) > 0) &&
        canEdit(selected.item);
    let trouble = clash && "Overlaps " + clash.item.name.toLowerCase();
    if (lost) trouble = "Outside the home";
    else if (!clash && touched && canEdit(selected.item)) {
      clash = barred(relatives);
      trouble = clash && "Blocks the " + clash.item.name.toLowerCase();
    }
    bad = !!trouble;
    el("clash").hidden = !trouble;
    el("clash").textContent = trouble ?? "";
  }
  function panel(name?: "colours" | "sizes") {
    for (const id of ["colours", "sizes"] as const) {
      const open = id === name && el(id).hidden;
      el(id).hidden = !open;
      el(id + "Button").setAttribute("aria-expanded", String(open));
    }
    // The bar keeps its place while it grows.
    wake(300);
  }
  el("coloursButton").onclick = () => panel("colours");
  el("sizesButton").onclick = () => panel("sizes");
  const size = (e: Entity) => {
    const scale = plan.variant.edits[e.id]?.scale ?? [1, 1, 1];
    return e.bounds
      .getSize(new T.Vector3())
      .toArray()
      .map((n, k) => n * scale[k]);
  };
  function fill() {
    const e = selected;
    if (!e) return;
    const movable = canEdit(e.item),
      sizable = ["Furniture", "Decoration"].includes(e.item.layer),
      saved = plan.variant.edits[e.id];
    el("fixed").hidden = movable;
    el("fixed").title = e.item.fixedReason ?? "";
    for (const id of ["rotate", "coloursButton", "sizesButton", "remove"])
      el(id).hidden = !movable;
    el("duplicate").hidden = !copyable(e);
    // A chair of a table is a product of its own.
    const sold = part?.item.product ? part.item : e.item,
      { product } = sold,
      name = product?.name ?? sold.name,
      key = JSON.stringify([name, product?.url, !!product]);
    if (el("name").dataset.key !== key) {
      el("name").dataset.key = key;
      el("name").replaceChildren(
        product ? productName(name, product.url) : name,
      );
      el("name").title = name;
    }
    el("price").hidden = product?.price === undefined;
    el("price").textContent =
      product?.price === undefined ? "" : euros(product.price);
    el("dimensions").hidden = !sizable;
    const active = part?.item.action
      ? part
      : e.item.action
        ? e
        : e.item.light
          ? switchOf(e)
          : undefined;
    el("action").hidden = !active;
    if (active) {
      const button = el("action"),
        lamp = active.item.action === "switch",
        words = plan.prompt(active);
      button.replaceChildren(lamp ? createElement(Lightbulb) : words);
      button.classList.toggle("icon", lamp);
      button.classList.toggle("lit", lamp && plan.active(active));
      button.title = lamp ? words : "";
      button.setAttribute("aria-label", words);
      el("action").onclick = () => plan.toggle(active);
    }
    const values: Record<string, number> = {
      angle: degrees((now(e).yaw * 180) / Math.PI),
      above: (now(e).p[1] + e.bounds.min.y * (saved?.scale?.[1] ?? 1)) * 100,
    };
    size(e).forEach(
      (n, k) => (values[["width", "tall", "depth"][k]] = n * 100),
    );
    for (const [id, value] of Object.entries(values))
      if (document.activeElement !== field(id))
        field(id).value = String(+value.toFixed(1));
    el("resetSize").hidden = !saved?.scale;
    const color = saved?.color ?? "";
    el("swatch").style.background = color || tone(e);
    for (const b of el("swatches").querySelectorAll<HTMLElement>(
      "[data-color]",
    ))
      b.setAttribute("aria-pressed", String(b.dataset.color === color));
    field("tint").value = color || tone(e);
    el("custom").classList.toggle(
      "active",
      !!color && !Object.values(finishes).includes(color),
    );
  }
  function switchOf(e: Entity) {
    const from = e.room.links.find(
      (l) => l.kind === "power" && l.to === e.item.id,
    )?.from;
    return list.find((o) => o.room === e.room && o.item.id === from);
  }
  for (const [name, color] of [["Original", ""], ...Object.entries(finishes)]) {
    const swatch = make("button", {
      type: "button",
      title: name,
      className: "swatch",
      onclick: () => {
        const e = selected!;
        plan.place(e, { color: color || undefined });
      },
      onpointerenter: () =>
        selected && plan.try(selected, { color: color || undefined }),
      onpointerleave: () => plan.look(),
    });
    swatch.dataset.color = color;
    swatch.setAttribute("aria-label", name);
    if (color) swatch.style.background = color;
    el("swatches").insertBefore(swatch, el("custom"));
  }
  field("tint").oninput = () =>
    selected && plan.try(selected, { color: field("tint").value });
  field("tint").onchange = () =>
    selected && plan.place(selected, { color: field("tint").value });
  // Free space of the saved placement towards a direction.
  let still: { id: string; free: number[] } | undefined;
  function clearance(e: Entity, [x, z]: Flat) {
    const free = still?.id === e.id ? still.free : measured;
    const [u, w] = turn([x, z], -yawOf(e));
    const side = Math.abs(u) > Math.abs(w) ? (u > 0 ? 0 : 2) : w > 0 ? 1 : 3;
    return free[side] ?? Infinity;
  }
  // Fields show the result while typing and save when they lose focus.
  function typed(id: string): Placement | undefined {
    const e = selected!,
      value = +field(id).value;
    if (!field(id).value || !field(id).checkValidity()) return;
    if (id === "angle") return { yaw: (value * Math.PI) / 180 };
    const scale = [...(plan.variant.edits[e.id]?.scale ?? [1, 1, 1])] as V;
    const p = [...now(e).p] as V;
    if (id === "above") p[1] = value / 100 - e.bounds.min.y * scale[1];
    else {
      const k = ["width", "tall", "depth"].indexOf(id);
      const foot = p[1] + e.bounds.min.y * scale[1];
      const before = e.bounds.getSize(new T.Vector3()).toArray()[k];
      const grown = value / 100 - before * scale[k];
      scale[k] = value / 100 / before;
      // The side at the closest wall or neighbour stays where it is.
      if (k !== 1) {
        const axis = turn(k ? [0, 1] : [1, 0], now(e).yaw),
          free = [1, -1].map((s) => {
            const world = turn(axis, yawOf(e));
            return clearance(e, [world[0] * s, world[1] * s]);
          });
        const near = Math.min(...free);
        if (near < 0.5) {
          const away = free[0] < free[1] ? -1 : 1;
          p[0] += (axis[0] * away * grown) / 2;
          p[2] += (axis[1] * away * grown) / 2;
        }
      }
      // Keeps standing where it stood.
      p[1] = foot - e.bounds.min.y * scale[1];
    }
    return { p, scale };
  }
  for (const id of ["width", "tall", "depth", "angle", "above"]) {
    let before = "";
    field(id).onfocus = () => {
      before = field(id).value;
      still = selected && { id: selected.id, free: [...measured] };
      field(id).select();
    };
    field(id).oninput = () => selected && plan.try(selected, typed(id));
    field(id).onchange = () => {
      const next = selected && typed(id);
      if (!next) {
        plan.look();
        shake(field(id));
      } else if (field(id).value !== before) plan.place(selected!, next);
      field(id).blur();
      fill();
    };
    field(id).onkeydown = (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        field(id).value = before;
        plan.look();
        field(id).blur();
      }
    };
  }
  el("resetSize").onclick = () => {
    const e = selected!,
      scale = plan.variant.edits[e.id]?.scale?.[1] ?? 1,
      p = [...now(e).p] as V;
    p[1] += e.bounds.min.y * (scale - 1);
    plan.place(e, { p, scale: undefined });
  };
  el("ask").onclick = () => selected && ask(part ?? selected);
  function select(e?: Entity, clicked?: Entity) {
    if (e !== selected) {
      panel();
      plan.look();
      undock(bar);
      say(e ? `${e.item.name}, ${e.room.name}` : "");
    }
    selected = e;
    // Its tools go away. The keyboard goes on in the scene.
    if (!e && bar.contains(document.activeElement))
      document.querySelector("canvas")!.focus({ preventScroll: true });
    part = clicked === e ? undefined : clicked;
    bar.hidden = !e;
    seen = "";
    if (e) {
      survey(e);
      fill();
      inspect();
    }
    wake();
  }
  // The same piece and the same part of it.
  const holds = (e: Entity, clicked?: Entity) =>
    e === selected && part === (clicked === e ? undefined : clicked);
  // Only what is in view can be changed.
  const handy = () => !!selected && canEdit(selected.item) && !bar.hidden;
  function rotate(by: number) {
    if (!handy()) return;
    const e = selected!,
      yaw = now(e).yaw + by;
    // Turning next to a wall must not push the object through it.
    plan.try(e, { yaw });
    e.sync(plan.shown, 0);
    for (const o of family(e)) o.sync(plan.shown, 0);
    const own = block(e);
    const { p } = moved(e, { p: now(e).p, block: own }, [0, 0], true);
    plan.place(e, { p, yaw });
  }
  el("rotate").onclick = () => rotate(-quarter);
  function remove() {
    if (!handy()) return;
    const e = selected!,
      { name } = e.item;
    select();
    if (plan.remove(e)) toast(name + " removed", ["Undo", plan.undo]);
  }
  el("remove").onclick = remove;
  // Puts a new piece where there is room for it, as one step to undo.
  function add(
    room: string,
    from: { kind?: Kind; of?: string },
    at: V,
    like?: Placement,
  ) {
    const id = plan.add(room, from, at, like),
      e = id && list.find((o) => o.id === id);
    if (!e) return;
    e.sync(plan.state, 1);
    survey(e);
    const own = block(e),
      by = vacancy(own, obstacles, outlines(own), yawOf(e));
    if (by) {
      const [dx, dz] = local(e, by),
        { p } = now(e);
      plan.place(e, { p: [p[0] + dx, p[1], p[2] + dz] }, "add:" + id);
    }
    select(e);
    say(e.item.name + " added");
  }
  function duplicate() {
    if (!handy() || !copyable(selected!)) return;
    const e = selected!,
      { p, yaw } = now(e),
      { scale, color } = plan.variant.edits[e.id] ?? {};
    add(e.room.id, e.added ? pick(e.origin!) : { of: e.id }, p, {
      yaw,
      scale,
      color,
    });
  }
  const pick = ({ kind, of }: { kind?: Kind; of?: string }) =>
    kind ? { kind } : { of };
  const copyable = (e: Entity) => canEdit(e.item) && !e.owner && !e.item.light;
  el("duplicate").onclick = duplicate;
  // Clearances to the neighbours. A click sets an exact distance.
  const tags = [0, 1, 2, 3].map((side) => {
    const input = make("input", {
      type: "number",
      min: "0",
      max: "2000",
      step: "any",
      hidden: true,
    });
    input.setAttribute("aria-label", "Distance in cm");
    const label = make("span");
    const tag = make(
      "button",
      { type: "button", title: "Set this distance", hidden: true },
      label,
      input,
    );
    el("gaps").append(tag);
    let open = false;
    const close = () => {
      open = false;
      input.hidden = true;
      label.hidden = false;
      wake();
    };
    tag.onclick = () => {
      if (!input.hidden) return;
      input.value = String(+(measured[side] * 100).toFixed(1));
      open = true;
      input.hidden = false;
      label.hidden = true;
      input.select();
    };
    input.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") close();
      if (ev.key === "Enter") input.blur();
    };
    input.onblur = () => {
      if (!open || !selected) return;
      const same = input.value === String(+(measured[side] * 100).toFixed(1));
      // Beyond the opposite side it would leave the room.
      const most = measured[side] + Math.max(0, measured[(side + 2) % 4]);
      if (+input.value / 100 > most + 0.0005) {
        shake(tag);
        toast("At most " + cm(most));
        return close();
      }
      if (!input.value || !input.checkValidity()) shake(tag);
      if (same || !input.value || !input.checkValidity()) return close();
      const e = selected,
        { along } = edge(block(e), side, yawOf(e));
      const by = measured[side] - +input.value / 100;
      const [dx, dz] = local(e, [along[0] * by, along[1] * by]);
      const { p } = now(e);
      close();
      plan.place(e, { p: [p[0] + dx, p[1], p[2] + dz] });
    };
    return { tag, label, input };
  });
  // Where the number of a line can stand: close to the piece, whatever the
  // distance, or beside a line that is shorter than its number.
  function places(at: NonNullable<ReturnType<typeof line>>) {
    const end = at.at(at.length),
      begin = at.at(0),
      flat = Math.abs(end.x - begin.x) > Math.abs(end.y - begin.y),
      first = at.at(Math.min(at.length / 2, 42));
    const beside = (by: number) =>
      flat
        ? { x: first.x, y: first.y + by }
        : { x: first.x + by * 2, y: first.y };
    const around = [-20, 20, -46, 46].map((n) => beside(flat ? n : -n));
    if (at.length < (flat ? 62 : 26)) return around;
    const along = [];
    for (let n = 42; n < at.length; n += 14) along.push(at.at(n));
    return [first, ...along, ...around];
  }
  // Grows sideways until both neighbours are reached.
  const broad = () => {
    const turns = Math.round((now(selected!).yaw / Math.PI) * 2);
    const side = Math.abs(turns) % 2;
    return [measured[side], measured[side + 2]];
  };
  el("gapFill").onclick = () => {
    const e = selected;
    if (!e) return;
    const [right, left] = broad(),
      { p, yaw } = now(e),
      scale = [...(plan.variant.edits[e.id]?.scale ?? [1, 1, 1])] as V;
    const wide = e.bounds.getSize(new T.Vector3()).x;
    scale[0] += (right + left) / wide;
    const side = Math.abs(Math.round((yaw / Math.PI) * 2)) % 2,
      by = (right - left) / 2;
    plan.place(e, {
      p: side ? [p[0], p[1], p[2] + by] : [p[0] + by, p[1], p[2]],
      scale,
    });
  };
  // Dragging the handle turns the object around its centre.
  let turning: { yaw: number; start: number } | undefined;
  let bearing: (ev: PointerEvent) => number | undefined = () => undefined;
  spin.onpointerdown = (ev) => {
    if (!selected) return;
    const start = bearing(ev);
    if (start === undefined) return;
    spin.setPointerCapture(ev.pointerId);
    turning = { yaw: now(selected).yaw, start };
    busy = true;
  };
  const turned = (ev: PointerEvent) => {
    const angle = bearing(ev);
    if (!turning || angle === undefined) return;
    const yaw = turning.yaw + angle - turning.start,
      step = Math.PI / 12,
      near = Math.round(yaw / step) * step;
    return !ev.altKey && Math.abs(yaw - near) < 0.09 ? near : yaw;
  };
  spin.onpointermove = (ev) => {
    const yaw = turned(ev);
    if (yaw !== undefined) plan.try(selected!, { yaw });
  };
  spin.onpointerup = (ev) => {
    const yaw = turned(ev),
      before = turning?.yaw;
    turning = undefined;
    busy = false;
    if (before === undefined) return;
    if (yaw !== undefined && Math.abs(yaw - before) > 0.001)
      plan.place(selected!, { yaw });
    else plan.look();
  };
  function cancel() {
    if (!turning) return false;
    turning = undefined;
    busy = false;
    plan.look();
    return true;
  }
  spin.onpointercancel = () => void cancel();
  // Added pieces are built again after some changes.
  const renew = () => {
    if (selected && !list.includes(selected))
      selected = list.find((e) => e.id === selected!.id) ?? selected;
  };
  plan.listen(() => {
    renew();
    if (
      selected &&
      (plan.variant.removed?.includes(selected.id) || !list.includes(selected))
    )
      select();
    else fill();
    seen = "";
  });
  return {
    holds,
    get selected() {
      return selected;
    },
    get clash() {
      return clash;
    },
    // Something is wrong with where the selection stands.
    get bad() {
      return !!selected && bad;
    },
    get dragging() {
      return busy;
    },
    set dragging(on: boolean) {
      busy = on;
    },
    select,
    // The next thing in view, for the keyboard.
    cycle(by: number) {
      const near = list.filter(
        (e) => e.g.visible && !e.owner && !structural(e) && canEdit(e.item),
      );
      if (!near.length) return;
      const at = selected ? near.indexOf(selected) : by > 0 ? -1 : 0;
      select(near[(at + by + near.length) % near.length]);
    },
    cancel,
    rotate,
    remove,
    add,
    duplicate,
    family,
    grab(e: Entity) {
      survey(e);
      return { p: now(e).p, block: block(e) };
    },
    moved,
    // Moves one centimetre in screen direction.
    nudge(by: Flat) {
      if (!handy()) return;
      const e = selected!,
        { p } = now(e),
        [dx, dz] = local(e, by);
      plan.place(e, { p: [p[0] + dx, p[1], p[2] + dz] }, "nudge:" + e.id);
      nudged = true;
    },
    aim(fn: typeof bearing) {
      bearing = fn;
    },
    // Poses tell when anything has moved.
    paint(camera: T.Camera, inside: boolean, hide: boolean, poses: string) {
      renew();
      // What is hidden cannot stay selected.
      if (selected && !selected.g.visible && !plan.peeking && !busy) select();
      const e = selected;
      const visible = !!e && e.g.visible && !hide;
      if (e && seen !== poses) {
        seen = poses;
        if (!busy) survey(e);
        inspect();
        if (nudged) say(cm(Math.min(...measured)) + " free");
        nudged = false;
        const spare = canEdit(e.item) ? broad() : [];
        const total = (spare[0] ?? 0) + (spare[1] ?? 0);
        el("gapFill").hidden =
          !spare.length ||
          Math.min(...spare) < 0 ||
          total < 0.005 ||
          total > 1.2 ||
          Math.abs(Math.sin(2 * now(e).yaw)) > 0.02;
      }
      const labels: { x: number; y: number }[] = [];
      const own = visible ? block(e) : undefined;
      const yaw = e ? yawOf(e) : 0;
      // The closest neighbours matter most and choose their place first.
      const order = [0, 1, 2, 3].sort((a, b) => measured[a] - measured[b]),
        taken: { x: number; y: number; w: number }[] = [];
      for (const side of order) {
        const { tag, label } = tags[side],
          free = measured[side];
        let at: ReturnType<typeof line>;
        if (own && !inside && free > 0.004 && free < 30) {
          const { point, along } = edge(own, side, yaw),
            y = own.lo + 0.02;
          at = line(
            "gap:" + side,
            camera,
            new T.Vector3(point[0], y, point[1]),
            new T.Vector3(
              point[0] + along[0] * free,
              y,
              point[1] + along[1] * free,
            ),
          );
        } else line("gap:" + side);
        if (!at) {
          tag.hidden = true;
          continue;
        }
        label.textContent = cm(free);
        const w = label.textContent.length * 7 + 14;
        const spot = places(at).find(
          ({ x, y }) =>
            x > w / 2 &&
            x < innerWidth - w / 2 &&
            !taken.some(
              (o) =>
                Math.abs(o.x - x) < (o.w + w) / 2 + 2 && Math.abs(o.y - y) < 26,
            ),
        );
        // Its line stays. A field in use never disappears.
        tag.hidden = !spot && !tag.contains(document.activeElement);
        if (!spot) continue;
        const { x, y } = spot;
        taken.push({ x, y, w });
        tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        labels.push({ x, y: y - 12 }, { x, y: y + 12 });
      }
      const corners = own
        ? own.corners.flatMap(([x, z]) =>
            [own.lo, own.hi].map((y) =>
              project(new T.Vector3(x, y, z), camera),
            ),
          )
        : [];
      const points = corners.filter((p) => !!p);
      const seenAt = points.some(
        ({ x, y }) => x > 0 && y > 0 && x < innerWidth && y < innerHeight,
      );
      bar.classList.toggle("quiet", busy);
      bar.hidden = !visible || !seenAt;
      if (busy) undock(bar);
      spin.hidden =
        !visible || inside || !canEdit(e.item) || (busy && !turning);
      if (!e || !own || !points.length) return;
      if (!spin.hidden) {
        const xs = own.corners.map((c) => c[0]),
          zs = own.corners.map((c) => c[1]);
        const centre = e.g.position;
        const far =
          Math.hypot(
            Math.max(...xs) - Math.min(...xs),
            Math.max(...zs) - Math.min(...zs),
          ) /
            2 +
          0.22;
        // At the corner with the most room between the labels.
        const spots = [1, 3, 5, 7].flatMap((k) => {
          const a = e.g.rotation.y + (k * Math.PI) / 4;
          const p = project(
            new T.Vector3(
              centre.x + far * Math.sin(a),
              own.lo + 0.02,
              centre.z + far * Math.cos(a),
            ),
            camera,
          );
          if (!p) return [];
          const free = Math.min(
            70,
            ...labels.map((l) => Math.hypot((l.x - p.x) / 1.6, l.y - p.y)),
          );
          return [{ ...p, free }];
        });
        // Stays under the hand that turns it.
        if (!turning)
          corner = spots.reduce(
            (best, p, k) => (p.free > (spots[best]?.free ?? 0) + 6 ? k : best),
            0,
          );
        const at = spots[corner];
        if (at)
          labels.push({ x: at.x, y: at.y - 17 }, { x: at.x, y: at.y + 17 });
        if (at)
          spin.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
        else spin.hidden = true;
      }
      const xs = points.map((p) => p.x);
      const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
      dock(bar, [...points, ...labels.map(({ y }) => ({ x: middle, y }))]);
    },
  };
}
export type Objects = ReturnType<typeof objects>;
