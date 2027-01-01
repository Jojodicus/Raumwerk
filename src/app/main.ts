import "./style.css";
import * as T from "three";
import { project } from "#project";
import { canEdit, transform } from "../core/model";
import { storage } from "../persistence/storage";
import { physics, step } from "../physics/world";
import { bounce } from "../rendering/bounce";
import { entities, type Entity } from "../rendering/entities";
import { gliding } from "../rendering/glide";
import { lights } from "../rendering/lights";
import { outline } from "../rendering/outline";
import { ink } from "../rendering/plan";
import { view } from "../rendering/view";
import { apartment, away, floors, roomAt } from "../rooms/assembly";
import { catalog } from "./add";
import { cameras, type View } from "./camera";
import { save } from "./export";
import { gaze } from "./gaze";
import { shopping } from "./costs";
import { crowded, overhead, symbols } from "./lamps";
import { layouts } from "./layouts";
import { live } from "./live";
import { look, present } from "./look";
import { menus } from "./menus";
import { crossfade, glide } from "./motion";
import { notebook } from "./notes";
import { objects } from "./objects";
import { project as onScreen, sheet } from "./overlay";
import { pointer } from "./pointer";
import { floorOf, navigator, roomIdAt, roomOf, volume } from "./rooms";
import {
  awake,
  el,
  field,
  preference,
  say,
  toast,
  typing,
  wake,
  warn,
} from "./ui";
import { walker } from "./walk";
document.title = "Raumwerk · " + project.title;
const canvas = document.querySelector("canvas")!;
const spread = floors.flatMap((f) => f.outlines.flat()),
  side = (k: number) =>
    Math.max(...spread.map((p) => p[k])) - Math.min(...spread.map((p) => p[k]));
const v = view(canvas, project.focus, [side(0) / 2, side(1) / 2]),
  sim = await physics(project.start),
  { list, ensure } = await entities(v, sim),
  store = await storage(
    project.storage,
    (problem, unreadable) =>
      warn(problem, [
        unreadable ? "Download them" : "Save a backup",
        () => {
          if (!unreadable) return el("backup").click();
          save(unreadable, "json");
          store.release();
        },
      ]),
    (theirs, from) => shared.hear(theirs, from),
  ),
  plan = layouts(store, ensure),
  nearby = lights(v.renderer, list, v.sun);
// Bounced light reads the saved state. Its result adds to the lamps.
const light = v.contact
  ? bounce(v.renderer, v.scene, list, plan.state, v.ambient, nearby)
  : undefined;
if (light) nearby.add(light.grids);
v.renderer.localClippingEnabled = true;
const travel = gliding(nearby.stir),
  calm = matchMedia("(prefers-reduced-motion: reduce)");
for (const id of ["views", "rooms", "shows"]) glide(el(id));
// Everything stands where it was saved before anyone looks or walks.
for (const e of list) e.sync(plan.state, 1);
sim.world.step();
const eye = cameras(v),
  contour = outline(v.renderer),
  menu = menus(
    plan,
    v.model,
    list,
    (at) => {
      focused = "";
      if (eye.view === "walk") go(overview);
      eye.visit(at);
    },
    store,
    () => shared.connected,
  ),
  walk = walker(
    v.eye,
    sim,
    () => eye.inside,
    project.start,
    // Ctrl+D duplicates a selected piece.
    (e) => e.ctrlKey && e.code === "KeyD" && !!things.selected,
  );
const mouse = gaze(
  canvas,
  () => eye.view === "walk",
  () => {
    if (!mouse.held && mouse.on) learn("free");
    hand.forget();
    hint();
    wake();
  },
);
let focused = "";
const things = objects(plan, list, sim, (e) => {
  const at = new T.Box3().setFromObject(e.g).getCenter(new T.Vector3());
  const pose = apartment.find((a) => a.room === e.room)!.pose;
  things.select();
  notes.create({
    room: e.room.id,
    object: e.id,
    world: at.toArray(),
    local: transform(
      { p: [0, 0, 0], yaw: -pose.yaw },
      at
        .clone()
        .sub(new T.Vector3(...pose.p))
        .toArray(),
    ),
    snapped: false,
  });
});
const notes = notebook(
  plan,
  (point, room) => {
    if (focused && focused !== room) focus("");
    if (eye.view === "walk") {
      const spot = walk.viewpoint(room, point);
      if (spot) jump(() => walk.arrive(spot.x, spot.z, spot));
    } else eye.visit(point);
  },
  () => {
    hand.use(undefined);
    things.select();
    hint();
  },
  {
    connected: () => shared.connected,
    assistant: () => shared.assistant,
    call: () => shared.call(),
  },
  store,
);
const hand = pointer(canvas, list, eye, plan, things, walk, mouse, {
  pin: (a) => notes.create(a),
  keep: (a, b) => notes.create(a, b),
  leave: () => {
    notes.close();
    menu.unflag();
  },
  stepped: () => learn("walk"),
  // A chosen room follows a piece that was carried into the next one.
  dropped: () => {
    if (!focused || eye.view === "walk" || !things.selected) return;
    const room = roomOf(things.selected, list);
    if (room !== focused) focus(room);
  },
  visit: enter,
  toggle,
  hint,
  open: () => !!notes.active || !!document.querySelector(".menu:popover-open"),
});
let told = -Infinity;
const shared = live(
  plan,
  store,
  () => things.dragging,
  ({ notes: answers, layouts: fresh }) => {
    if (fresh.length) {
      const at = () => plan.state.variants.findIndex((v) => v.id === fresh[0]);
      told = performance.now();
      toast("New layout: " + plan.state.variants[at()].name, [
        "Show",
        () => plan.open(at()),
      ]);
    }
    // The answer that comes with a layout does not hide it.
    else if (answers.length && performance.now() - told > 7000)
      toast(
        answers.length === 1
          ? "Your assistant answered a note"
          : `Your assistant answered ${answers.length} notes`,
        ["Show", notes.showList],
      );
  },
  () => notes.follow(),
);
const rooms = navigator(v.scene, list, choose, (x, z) => {
  const id = roomIdAt(x, z);
  if (id) jump(() => walk.arrive(x, z));
});
// New pieces appear in front of the walker or in the middle of the view.
catalog(
  v,
  plan,
  list,
  (kind) => {
    hand.use(undefined);
    const at = walk.position(),
      p =
        eye.view === "walk"
          ? {
              x: at.x - 1.8 * Math.sin(walk.yaw),
              z: at.z - 1.8 * Math.cos(walk.yaw),
            }
          : hand.floorAt(innerWidth / 2, innerHeight / 2);
    let room = focused || (p && roomIdAt(p.x, p.z));
    if (eye.view === "walk") room = roomIdAt(at.x, at.z) ?? room;
    room ||= apartment[0].room.id;
    // Outside the room its middle is closest.
    const spot =
      p && roomIdAt(p.x, p.z) === room
        ? new T.Vector3(p.x, 0, p.z)
        : new T.Box3().setFromPoints(volume(room)).getCenter(new T.Vector3());
    const { pose } = apartment.find((a) => a.room.id === room)!;
    const [x, , z] = transform({ p: [0, 0, 0], yaw: -pose.yaw }, [
      spot.x - pose.p[0],
      0,
      spot.z - pose.p[2],
    ]);
    things.add(room, { kind }, [x, 0, z]);
  },
  (e) => {
    if (focused && roomOf(e, list) !== focused) focus("");
    things.select(e);
  },
  () => {
    if (hand.tool !== "pin") el("pin").click();
  },
);
shopping(plan, list);
function toggle(e: Entity) {
  plan.toggle(
    e,
    eye.inside ? e.g.worldToLocal(v.eye.position.clone()) : undefined,
  );
}

// Moving between views.
let overview: Exclude<View, "walk"> = "orbit";
// Words only for what a new user cannot see, until it was done once. Fingers
// have no pointer that shows what a tool will hit.
const touch = matchMedia("(pointer: coarse)").matches;
const learned = preference<string[]>("learned", []);
function learn(step: string) {
  if (!learned.value.includes(step)) learned.value = [...learned.value, step];
  hint();
}
function hint() {
  const tap = touch ? "Tap" : "Click";
  const words = hand.tool
    ? { pin: "Tap the spot", measure: "Tap two points" }[hand.tool]
    : eye.view === "walk"
      ? mouse.held
        ? "Esc frees the pointer"
        : mouse.on
          ? "Click to look around"
          : `${tap} the floor to walk`
      : touch
        ? "Tap a piece to move it"
        : eye.view === "top"
          ? "Drag a piece to move it"
          : "Click a piece to move it";
  el("hint").textContent = words;
  el("hint").hidden = hand.tool
    ? !touch
    : eye.view === "walk" && mouse.on
      ? mouse.held && learned.value.includes("free")
      : learned.value.includes(eye.view === "walk" ? "walk" : "move");
  el("gaze").hidden = !mouse.able || eye.view !== "walk";
  el("gaze").setAttribute("aria-pressed", String(mouse.on));
}
function show(next: View) {
  if (next !== "walk") overview = next;
  document.body.dataset.view = next;
  for (const id of ["top", "orbit", "walk"])
    el(id).setAttribute("aria-pressed", String(id === next));
  el("map").toggleAttribute("hidden", next !== "walk");
  el("zoom").hidden = next === "walk";
  hand.cancel();
  hint();
  say({ top: "Plan", orbit: "3D", walk: "Walk" }[next]);
}
function go(next: View) {
  if (next === eye.view) return;
  if (next === "walk") return enter();
  const inside = eye.view === "walk";
  if (inside) return jump(leave);
  arrive();
  function leave() {
    walk.stop();
    // The overview follows when you left the chosen room.
    const { x, z } = walk.position(),
      here = roomIdAt(x, z);
    if (focused && here && here !== focused) {
      focused = here;
      eye.frame(volume(here), false);
    }
    arrive();
  }
  function arrive() {
    eye.go(next, !inside);
    show(next);
  }
}
// Walks from where the walker stands, a given point or in front of the
// selection.
function enter(x?: number, z?: number) {
  jump(() => stand(x, z));
}
function stand(x?: number, z?: number) {
  const { selected } = things;
  if (x !== undefined && z !== undefined) {
    if (!walk.arrive(x, z)) return toast("No space to stand here");
  } else if (selected) {
    const spot = walk.viewpoint(
      roomOf(selected, list),
      new T.Box3().setFromObject(selected.g).getCenter(new T.Vector3()),
    );
    if (spot) walk.arrive(spot.x, spot.z, spot);
  } else {
    // Furniture may have been moved here since.
    const at = walk.position();
    walk.arrive(at.x, at.z, { yaw: walk.yaw, pitch: walk.pitch });
  }
  // Looking around must not carry the selection along.
  things.select();
  walk.paint(1, menu.height);
  eye.go("walk", false);
  show("walk");
  void mouse.hold();
}
// Dragging or a captured mouse.
function switchLook() {
  things.select();
  notes.close();
  mouse.switch();
}
el("gaze").onclick = switchLook;
// An address can ask for an exact start.
const pinned = location.hash.startsWith("#view=");
// A blend instead of a flight through walls.
const jump = (arrive: () => void) =>
  crossfade(() => {
    arrive();
    draw(performance.now(), true);
  }, v.fast);
function focus(id: string) {
  focused = id;
  if (things.selected && id && roomOf(things.selected, list) !== id)
    things.select();
  // The walker waits in the chosen room.
  const { x, z } = walk.position();
  if (id && roomIdAt(x, z) !== id) {
    const spot = walk.viewpoint(id);
    if (spot) walk.arrive(spot.x, spot.z, spot);
  }
  eye.frame(volume(id || undefined));
}
function choose(id: string) {
  rooms.highlight();
  if (eye.view !== "walk") return focus(id);
  if (!id) {
    focused = "";
    eye.frame(volume(), false);
    return go(overview);
  }
  const spot = walk.viewpoint(id);
  if (spot) jump(() => walk.arrive(spot.x, spot.z, spot));
  else toast("No space to stand here");
}
for (const id of ["top", "orbit"] as const) el(id).onclick = () => go(id);
const zoom = (by: number) => eye.zoom(by, things.selected?.g.position);
el("closer").onclick = () => zoom(0.7);
el("farther").onclick = () => zoom(1 / 0.7);
el("fit").onclick = () => focus(focused);
// The walker can be dropped anywhere. Its marker shows where Walk begins.
for (const id of ["walk", "you"]) {
  const start = new T.Vector2(),
    peg = el("pegman"),
    grip = el(id);
  let carried = false;
  const target = (ev: PointerEvent) => {
    if (document.elementFromPoint(ev.clientX, ev.clientY) !== canvas) return;
    const p = hand.floorAt(ev.clientX, ev.clientY),
      room = p && roomIdAt(p.x, p.z);
    return room && (!focused || focused === room) ? { ...p, room } : undefined;
  };
  const drop = () => {
    peg.hidden = true;
    grip.classList.remove("carried");
    rooms.highlight();
  };
  grip.onpointerdown = (ev) => {
    start.set(ev.clientX, ev.clientY);
    carried = false;
    grip.setPointerCapture(ev.pointerId);
  };
  grip.onpointermove = (ev) => {
    if (!grip.hasPointerCapture(ev.pointerId) || eye.view === "walk") return;
    if (start.distanceTo(new T.Vector2(ev.clientX, ev.clientY)) > 8)
      carried = true;
    if (!carried) return;
    peg.hidden = false;
    grip.classList.add("carried");
    peg.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -85%)`;
    rooms.highlight(target(ev)?.room);
  };
  grip.onpointerup = (ev) => {
    if (!carried) return;
    const p = target(ev);
    if (p) {
      drop();
      enter(p.x, p.z);
      return;
    }
    // Nowhere to stand: it returns.
    const { left, top, width } = grip.getBoundingClientRect();
    peg.animate(
      { transform: `translate(${left + width / 2 - 22}px, ${top}px)` },
      { duration: 220, easing: "ease-out" },
    ).onfinish = drop;
  };
  grip.onpointercancel = drop;
  grip.onclick = () => {
    if (!carried) go("walk");
    carried = false;
  };
}
// Going back also shows where something changed.
function revert(step: () => void) {
  const parts = () => {
    const { edits, removed = [], additions = [] } = plan.variant;
    return new Map(
      list.map((e) => [
        e.id,
        JSON.stringify([
          edits[e.id],
          removed.includes(e.id),
          additions.some((a) => a.id === e.id),
        ]),
      ]),
    );
  };
  const { active } = plan.state,
    before = parts();
  step();
  // The change was made in another layout, which is shown again.
  if (plan.state.active !== active) toast("Back in " + plan.variant.name);
  if (!focused || eye.view === "walk" || plan.state.active !== active) return;
  const after = parts();
  const changed = [...after, ...before].filter(
    ([id]) => before.get(id) !== after.get(id),
  );
  const homes = changed.map(([id]) => id.split("/")[0]);
  if (homes.length && !homes.includes(focused)) focus(homes[0]);
}
el("undo").onclick = () => revert(plan.undo);
el("redo").onclick = () => revert(plan.redo);
plan.listen(() => {
  // Moving something once is enough to know how.
  if (Object.keys(plan.variant.edits).length) learn("move");
  el("undo").disabled = !plan.undoable;
  el("redo").disabled = !plan.redoable;
});
// Nothing stays selected out of sight.
el("visibility").addEventListener("click", () => {
  if (things.selected && menu.hides(things.selected)) things.select();
});
let target: Entity | undefined;
el("use").onclick = () => target && toggle(target);

addEventListener("keydown", (ev) => {
  if (document.querySelector("dialog[open]")) return;
  const key = ev.key.toLowerCase();
  if (ev.key === "Escape") {
    if (mouse.held) return mouse.release();
    // An open menu closes by itself.
    if (document.querySelector(".menu:popover-open")) return;
    if (hand.cancel() || things.cancel()) hint();
    else if (notes.active) notes.close();
    else if (hand.tool) hand.use(undefined);
    else if (things.selected) things.select();
    else if (notes.listed) notes.hideList();
    hint();
    // The keyboard goes on where it can do something.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        canvas.focus({ preventScroll: true });
    });
    return;
  }
  if (typing(ev.target) || things.dragging) return;
  if (ev.target === canvas && !ev.ctrlKey && !ev.metaKey) {
    if (ev.key === "Enter") {
      if (hand.tool) hand.press();
      else things.cycle(ev.shiftKey ? -1 : 1);
      return;
    }
    // From a selected piece straight to its tools.
    if (ev.key === "Tab" && !ev.shiftKey && !el("bar").hidden) {
      ev.preventDefault();
      el("bar").querySelector<HTMLElement>("button:not([hidden])")?.focus();
      return;
    }
  }
  // Ctrl also crouches, and doors open all the same.
  const crouching = eye.inside && ev.ctrlKey && key === "e";
  if ((ev.ctrlKey || ev.metaKey) && !crouching) {
    if (!["z", "y", "d"].includes(key)) return;
    ev.preventDefault();
    if (key === "d") return things.duplicate();
    revert(key === "y" || ev.shiftKey ? plan.redo : plan.undo);
    return;
  }
  if (ev.altKey) return;
  const arrow = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[ev.key];
  if (arrow && eye.view !== "walk" && hand.tool) {
    ev.preventDefault();
    const by = ev.shiftKey ? 48 : 8;
    hand.steer(arrow[0] * by, arrow[1] * by);
    return;
  }
  if (arrow && eye.view !== "walk" && things.selected) {
    ev.preventDefault();
    const turn =
      eye.view === "top"
        ? 0
        : (Math.round(v.controls.getAzimuthalAngle() / (Math.PI / 2)) *
            Math.PI) /
          2;
    const by = new T.Vector2(arrow[0], arrow[1])
      .rotateAround(new T.Vector2(), -turn)
      .multiplyScalar(ev.shiftKey ? 0.1 : 0.01);
    things.nudge([by.x, by.y]);
    return;
  }
  if (ev.repeat) return;
  const act: Record<string, () => void> = {
    "1": () => go("top"),
    "2": () => go("orbit"),
    "3": () => go("walk"),
    m: () => hand.use("measure"),
    n: () =>
      things.selected && !el("bar").hidden
        ? el("ask").click()
        : hand.use("pin"),
    r: () => things.rotate(ev.shiftKey ? Math.PI / 2 : -Math.PI / 2),
    i: () => el("add").click(),
    f: () => eye.view !== "walk" && focus(focused),
    e: () => eye.inside && target && toggle(target),
    v: () => eye.view === "walk" && mouse.able && switchLook(),
    delete: things.remove,
    backspace: things.remove,
    "?": () => el("helpButton").click(),
  };
  if (!Object.hasOwn(act, key)) return;
  ev.preventDefault();
  act[key]();
});
addEventListener(
  "keydown",
  (ev) => ev.key === "Tab" && document.body.classList.add("keyboard"),
  true,
);
addEventListener(
  "pointerdown",
  () => document.body.classList.remove("keyboard"),
  true,
);

// Shadows and contact shading.
const soft = preference<boolean>("soft", true);
field("quality").checked = soft.value;
function quality() {
  const on = (soft.value = field("quality").checked);
  v.renderer.shadowMap.enabled = on && shadowed;
  v.contact = on && shaded;
  v.renderer.shadowMap.needsUpdate = true;
  v.scene.traverse((o) => {
    if (o instanceof T.Mesh)
      for (const m of [o.material].flat()) m.needsUpdate = true;
  });
}
const shadowed = v.renderer.shadowMap.enabled,
  shaded = v.contact;
el("softRow").hidden = !shadowed && !shaded;
field("quality").onchange = quality;
if (!soft.value) quality();
if (light) {
  v.scene.environmentIntensity = 0.45;
  v.renderer.toneMappingExposure = 0.62;
}

// Aids for people who model rooms.
const debug = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0x0a8f5c, depthTest: false }),
  ),
  markers = new T.Group();
const ring = new T.Mesh(
  new T.RingGeometry(0.17, 0.23, 40),
  new T.MeshBasicMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  }),
);
ring.rotation.x = -Math.PI / 2;
ring.visible = false;
v.scene.add(debug, markers, ring);
for (const { room, pose } of apartment)
  for (const port of room.ports) {
    const marker = new T.LineSegments(
      new T.EdgesGeometry(
        new T.BoxGeometry(port.width, port.height, port.depth),
      ),
      new T.LineBasicMaterial({ color: 0xc06a00, depthTest: false }),
    );
    marker.name = room.id;
    marker.position.set(...transform(pose, port.p));
    marker.position.y += port.height / 2;
    marker.rotation.y = pose.yaw + port.yaw;
    markers.add(marker);
  }

// Continue where this tab was. The assistant's changes reload the page.
const memory = project.storage + "-view";
eye.frame(volume(), false);
el("walk").setAttribute("aria-pressed", "false");
show("orbit");
{
  const home = roomIdAt(project.start.x, project.start.z);
  const spot = pinned || !home ? undefined : walk.viewpoint(home);
  if (spot) walk.arrive(spot.x, spot.z, spot);
  else walk.arrive(project.start.x, project.start.z, project.start);
}
if (!pinned)
  try {
    const saved = JSON.parse(sessionStorage.getItem(memory) ?? "null") as
      | (ReturnType<typeof eye.save> & {
          focused: string;
          stood?: { x: number; z: number; yaw: number };
        })
      | null;
    if (saved && (!saved.focused || floorOf(saved.focused))) {
      focused = saved.focused;
      const { stood } = saved;
      if (stood) walk.arrive(stood.x, stood.z, stood);
      eye.restore(saved);
      show(saved.view);
    }
  } catch {
    sessionStorage.removeItem(memory);
  }
addEventListener("pagehide", () => {
  try {
    sessionStorage.setItem(
      memory,
      JSON.stringify({
        ...eye.save(),
        focused,
        stood: { ...walk.position(), yaw: walk.yaw },
      }),
    );
  } catch {
    // Private windows can refuse storage.
  }
});
plan.refresh();
// The first pictures can be drawn before everything has reached the card.
wake(1500);

// The scene is redrawn only after input or when something in it changes.
let fresh = 2,
  arranged = 0,
  drawn: number[] = [],
  placed = "";
const alert = () => {
  fresh = 2;
  wake();
};
for (const type of [
  "pointerdown",
  "pointerup",
  "pointercancel",
  "click",
  "wheel",
  "keydown",
  "keyup",
  "input",
  "change",
  "load",
  "resize",
  "focus",
])
  addEventListener(type, alert, { capture: true, passive: true });
// Bars and lists do not change the picture under them.
let over: EventTarget | null = null;
addEventListener(
  "pointermove",
  (ev) => {
    if (ev.target === canvas || over === canvas || ev.buttons) alert();
    over = ev.target;
  },
  { capture: true, passive: true },
);
document.addEventListener("visibilitychange", alert);
canvas.addEventListener("webglcontextrestored", alert);
let seen = plan.shown;
// Everything beyond a chosen room is cut off, a wall's thickness outside.
const around = [
  new T.Plane(new T.Vector3(1, 0, 0)),
  new T.Plane(new T.Vector3(-1, 0, 0)),
  new T.Plane(new T.Vector3(0, 0, 1)),
  new T.Plane(new T.Vector3(0, 0, -1)),
];
ink.clippingPlanes = around;
let bounded: string | undefined;
function bound(id: string) {
  if (id === bounded) return;
  bounded = id;
  const { min, max } = new T.Box3().setFromPoints(volume(id || undefined)),
    spare = id ? 0.2037 : 1000;
  [-min.x, max.x, -min.z, max.z].forEach(
    (n, k) => (around[k].constant = n + spare),
  );
}
const seenFrom = (from: T.Vector3, o: T.Object3D) => {
  const by = o.getWorldPosition(new T.Vector3()).sub(from),
    far = by.length();
  const clear = sim.sight(from.toArray(), by.divideScalar(far).toArray(), far);
  return clear >= far - 0.2;
};
let rested = 0;
let last = performance.now(),
  acc = 0,
  frames = 0,
  sample = last;
function frame(now: number) {
  requestAnimationFrame(frame);
  draw(now);
}
// The room shown alone. The others blend in and out.
let alone = "",
  blending = false;
function draw(now: number, fading = false) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // Tools, menus and notes need the pointer.
  if (
    mouse.held &&
    (eye.view !== "walk" ||
      things.selected ||
      notes.active ||
      document.querySelector("dialog[open], .menu:popover-open"))
  )
    mouse.release();
  // Nothing happens until the next input. Doors and light have come to rest.
  if (awake(now) || fresh > 0) rested = 0;
  else if (++rested > 60 && !field("performance").checked) return;
  acc += dt;
  while (acc >= step) {
    for (const e of list) e.sync(plan.shown, step);
    if (eye.inside) walk.step(step);
    else sim.world.step();
    acc -= step;
  }
  if (eye.view === "walk") walk.paint(acc / step, menu.height);
  const progress = eye.update(now),
    { inside } = eye,
    camera = eye.current();
  v.grid.visible = !inside;
  // Outer faces and cut walls lie outside the captured rooms.
  if (light)
    v.ambient.intensity = T.MathUtils.lerp(
      0.8,
      0.3,
      eye.view === "walk" ? progress : 0,
    );
  const plain = camera instanceof T.OrthographicCamera;
  // The rest of the home disappears on arrival.
  // While a piece is carried out of it, all rooms show where it can go.
  const leaving =
    things.dragging &&
    !!things.selected &&
    roomOf(things.selected, list) !== focused;
  const wanted = eye.view === "walk" || eye.flying || leaving ? "" : focused;
  if (wanted !== alone && !blending) {
    blending = true;
    const change = () => {
      blending = false;
      alone = wanted;
    };
    // The old picture stays until the new one is drawn.
    if (canvas.dataset.ready && !fading) return jump(change);
    change();
  }
  const isolated = alone;
  bound(isolated);
  const here = inside && roomIdAt(camera.position.x, camera.position.z);
  for (const e of list) {
    const { g, item } = e;
    // Walls and ceilings open towards the viewer. Things people move stay.
    const cut = canEdit(item) ? undefined : item.cut;
    const sliced =
      !inside &&
      ((cut &&
        (cut[1] ||
          (!plain &&
            new T.Vector3(...cut).dot(camera.position.clone().sub(g.position)) >
              0))) ||
        (!plain && rooms.fronts(e, camera.position, isolated)));
    const hidden = menu.hides(e);
    if (hidden) sim.hidden.add(e.id);
    else sim.hidden.delete(e.id);
    g.visible =
      !g.userData.transient &&
      !hidden &&
      (!isolated || rooms.shows(e, isolated)) &&
      (!sliced || !!light);
    for (const { mesh } of e.parts) mesh.material.clippingPlanes = around;
    // Sliced walls keep their lamps.
    // On the plan, lamps would cover what stands below. A symbol stands in.
    const symbol = plain && overhead(e);
    for (const { mesh, lintel } of e.parts)
      mesh.visible =
        !(light && sliced) &&
        !symbol &&
        !(plain && lintel) &&
        !mesh.userData.transient;
    e.plan(plain && !sliced);
    e.paint();
    // A reflection draws the home once more. Only where it can be seen.
    for (const plane of e.mirrors)
      plane.visible =
        !plain &&
        (inside
          ? e.room.id === here || seenFrom(camera.position, plane)
          : isolated === e.room.id ||
            plane
              .getWorldPosition(new T.Vector3())
              .distanceTo(camera.position) < 6);
    const pose = [
      g.visible,
      sliced,
      ...g.position,
      g.rotation.y,
      ...g.scale,
    ].join();
    if (g.userData.pose !== pose) {
      g.userData.pose = pose;
      nearby.stir(g.position);
      alert();
    }
  }
  // Lamps and windows of the closest rooms. Larger homes exceed what a
  // graphics card can shade at once.
  const centre = eye.view === "walk" ? v.eye.position : v.controls.target;
  if (
    nearby.choose((room) =>
      focused && eye.view !== "walk"
        ? Number(room.id !== focused)
        : away(floorOf(room.id), centre.x, centre.z),
    )
  )
    alert();
  const { spot } = hand;
  ring.visible = inside && !!spot;
  if (spot) ring.position.set(spot.x, spot.y + 0.012, spot.z);
  camera.updateMatrixWorld();
  // Damping goes on long after anyone could see it.
  const sight = [
      ...camera.matrixWorld.elements,
      ...camera.projectionMatrix.elements,
    ],
    looked =
      sight.length !== drawn.length ||
      sight.some((n, i) => Math.abs(n - drawn[i]) > 1e-4);
  if (looked || plan.shown !== seen) alert();
  const poses = list
    .map(({ g }) => [...g.position, g.rotation.y, ...g.scale].join())
    .join();
  if (poses !== placed || plan.shown !== seen) {
    light?.refresh(plan.shown);
    arranged = 0;
  } else if (!plan.peeking && !things.dragging && light?.settle()) alert();
  if (
    plain &&
    !things.dragging &&
    poses === placed &&
    Math.abs(Math.log2(eye.scale / arranged)) > 0.3
  )
    rooms.arrange((arranged = eye.scale));
  placed = poses;
  if (looked) drawn = sight;
  seen = plan.shown;
  const statistics = field("performance").checked;
  if (!statistics && fresh <= 0 && !awake(now)) {
    frames = 0;
    sample = now;
    return;
  }
  fresh--;
  target = undefined;
  if (inside && !hand.tool && !notes.active)
    target = hand.hovered?.item.action ? hand.hovered : hand.reachable();
  el("use").hidden = !target;
  if (target) el("useText").textContent = plan.prompt(target, true);
  markers.visible = !inside && field("ports").checked;
  for (const marker of markers.children)
    marker.visible = !focused || marker.name === focused;
  debug.visible = field("collisions").checked;
  if (debug.visible) {
    debug.geometry.dispose();
    debug.geometry = new T.BufferGeometry().setAttribute(
      "position",
      new T.BufferAttribute(sim.world.debugRender().vertices, 3),
    );
  }
  const { selected, clash } = things,
    marked = menu.marked(),
    flagged = menu.flagged();
  const still = !v.fast || calm.matches || things.dragging || fading;
  travel.during(list, now, still, () => {
    v.render(camera);
    contour(
      camera,
      flagged.length
        ? flagged
        : selected && !marked.length
          ? [...things.family(selected), ...(clash ? things.family(clash) : [])]
          : marked,
      hand.hovered && !things.dragging ? things.family(hand.hovered) : [],
      things.bad || flagged.length ? "#d9482b" : "#16a673",
    );
  });
  if (travel.running) wake();
  const flying = eye.flying;
  const visible = (p: T.Vector3) => {
    if (!inside) return true;
    const by = p.clone().sub(v.eye.position),
      far = by.length();
    return (
      sim.sight(
        v.eye.position.toArray(),
        by.divideScalar(far).toArray(),
        far,
      ) >=
      far - 0.2
    );
  };
  symbols(
    list,
    plain && eye.scale > crowded ? camera : undefined,
    things.selected,
    hand.hovered,
  );
  document.body.classList.toggle("comparing", menu.comparing);
  things.paint(
    camera,
    inside,
    flying || menu.comparing || !!hand.tool || !!notes.active,
    poses,
  );
  hand.paint(camera, visible);
  rooms.paint(
    camera,
    plain && menu.names && !selected,
    focused,
    eye.view === "walk",
  );
  notes.paint(
    camera,
    menu.pins && !flying && !hand.tool,
    eye.view === "walk" ? "" : focused,
    visible,
  );
  uncover(camera);
  // Only the plan needs the mark. In 3D it would be in the way.
  const { x: atX, z: atZ } = walk.position(),
    you =
      eye.view === "top" && !flying && !hand.tool && !notes.active
        ? onScreen(new T.Vector3(atX, 0, atZ), camera)
        : undefined,
    ahead =
      you &&
      onScreen(
        new T.Vector3(atX - Math.sin(walk.yaw), 0, atZ - Math.cos(walk.yaw)),
        camera,
      );
  el("you").hidden = !you;
  if (you && ahead)
    el("you").style.transform =
      `translate(${you.x}px, ${you.y}px) translate(-50%, -50%)`;
  if (you && ahead)
    el("you").style.setProperty(
      "--turn",
      Math.atan2(ahead.x - you.x, you.y - ahead.y) + "rad",
    );
  el("stats").hidden = !statistics;
  frames++;
  if (now - sample > 450) {
    const { render: r, memory: m } = v.renderer.info;
    el("stats").textContent = [
      Math.round((frames * 1000) / (now - sample)) +
        " FPS · " +
        ((now - sample) / frames).toFixed(1) +
        " ms",
      r.calls + " draw calls · " + r.triangles + " triangles",
      m.geometries + " geometries · " + m.textures + " textures",
      sim.world.bodies.len() +
        " bodies · " +
        (inside ? roomAt(v.eye.position.x, v.eye.position.z) : focused),
      camera.position
        .toArray()
        .map((n) => n.toFixed(2))
        .join(" / "),
      things.selected?.id ?? "–",
    ].join("\n");
    frames = 0;
    sample = now;
  }
  canvas.dataset.ready = "true";
}
// On phones, panels lie at an edge. What they are about moves out from under
// them, once for every panel that opens.
let uncovered = "";
function uncover(camera: T.Camera) {
  const { selected } = things,
    note = notes.active,
    panel = el(selected ? "bar" : "card");
  if (!sheet() || (!selected && !note) || panel.hidden) {
    uncovered = "";
    return;
  }
  if (eye.view === "walk" || eye.flying || things.dragging) return;
  const { left, top } = panel.getBoundingClientRect();
  const key = [selected?.id ?? note!.id, eye.view, left, top].join();
  if (key === uncovered) return;
  uncovered = key;
  const box = new T.Box3();
  if (selected) box.setFromObject(selected.g);
  else
    for (const p of [note!.start, note!.end ?? note!.start])
      box.expandByPoint(new T.Vector3(...p.world));
  const middle = box.getCenter(new T.Vector3()),
    at = onScreen(middle, camera),
    edges = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => {
      const corner = new T.Vector3(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      );
      return onScreen(corner, camera) ?? [];
    });
  if (!at || !edges.length) return;
  const side = innerHeight <= 520,
    reach = side
      ? Math.max(...edges.map((p) => p.x)) - left
      : Math.max(...edges.map((p) => p.y)) - top;
  if (reach < 0) return;
  // No further than the middle of what stays free.
  const room = side ? at.x - left / 2 : at.y - (top + 120) / 2;
  const by = Math.min(reach + 24, Math.max(0, room));
  if (by > 4) eye.push(middle, side ? -by : 0, side ? 0 : -by);
}
requestAnimationFrame(frame);
if (look)
  void present(
    look,
    plan,
    (next, room, piece) => {
      const e = piece ? list.find((o) => o.id === piece) : undefined;
      if (piece && (!e || !e.g.visible)) return "No piece " + piece;
      if (room && !floorOf(room))
        return `No room ${room}. Rooms: ${floors.map((f) => f.room.id).join(", ")}`;
      room ??= e && roomOf(e, list);
      focused = room ?? "";
      eye.frame(volume(room), false);
      if (next === "walk") {
        const spot = walk.viewpoint(
          room ?? floors[0].room.id,
          e && new T.Box3().setFromObject(e.g).getCenter(new T.Vector3()),
        );
        if (!spot) return "No space to stand there";
        walk.arrive(spot.x, spot.z, spot);
        walk.paint(1, 1.65);
      }
      eye.go(next, false);
      show(next);
      if (e) things.select(e);
      wake(500);
      return undefined;
    },
    () => !light || light.settled,
  );
