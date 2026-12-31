import { storage } from "../persistence/storage";
import { gestures } from "./gestures";
import "./style.css";
import * as T from "three";
import { view } from "../rendering/view";
import { entities, type Entity } from "../rendering/entities";
import { bounce } from "../rendering/bounce";
import { lights } from "../rendering/lights";
import { physics, step } from "../physics/world";
import { apartment, away, floors, roomAt } from "../rooms/assembly";
import { project } from "#project";
import { transform, canEdit } from "../core/model";
import { audit, describe } from "../core/audit";
import { el, hidden, panel } from "./ui";
import { editor } from "./editor";
import { input } from "./input";
document.title = "Raumwerk · " + project.title;
el("badge").textContent = project.badge;
const canvas = document.querySelector("canvas")!,
  spread = floors.flatMap((f) => f.outlines.flat()),
  side = (k: number) =>
    Math.max(...spread.map((p) => p[k])) - Math.min(...spread.map((p) => p[k])),
  v = view(canvas, project.focus, [side(0) / 2, side(1) / 2]),
  sim = await physics(project.start);
const { list, ensure } = entities(v, sim),
  edit = editor(v.model, await storage(project.storage), ensure),
  nearby = lights(v.renderer, list, v.sun),
  light = v.contact
    ? bounce(v.renderer, v.scene, list, edit.state, v.ambient, nearby)
    : undefined;
if (light) nearby.add(light.grids);
let mode = "inspect",
  camera: T.Camera = v.orbit,
  target: Entity | undefined;
const walking = () => mode === "walk";
const controls = input(
  canvas,
  v.eye,
  walking,
  () => edit.toggle(target, v.eye.position.clone()),
  project.start,
);
const highlight = new T.Box3Helper(new T.Box3(), 0x75ffca),
  debug = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0x42ffbc, depthTest: false }),
  ),
  markers = new T.Group();
v.scene.add(highlight, debug, markers);
for (const { room, pose } of apartment) {
  el("room").append(new Option(room.name, room.id));
  for (const port of room.ports) {
    const marker = new T.LineSegments(
      new T.EdgesGeometry(
        new T.BoxGeometry(port.width, port.height, port.depth),
      ),
      new T.LineBasicMaterial({ color: 0xffae42, depthTest: false }),
    );
    marker.name = room.id;
    marker.position.set(...transform(pose, port.p));
    marker.position.y += port.height / 2;
    marker.rotation.y = pose.yaw + port.yaw;
    markers.add(marker);
  }
}
const findings = audit(apartment);
function diagnostics() {
  panel("diagnostics", "Base model checks");
  el("measurements").textContent = apartment
    .filter((a) => !el("room").value || el("room").value === a.room.id)
    .map(
      ({ room: r }) =>
        r.name +
        " · " +
        r.items.length +
        " objects\n" +
        r.measures
          .slice(0, 3)
          .map((m) => m.value)
          .join(" × ") +
        " m" +
        r.ports
          .slice(0, 1)
          .map((p) => "\nOpening " + p.width + " × " + p.height + " m")
          .join(""),
    )
    .concat(
      findings.length
        ? "Check\n" + findings.map(describe).join("\n")
        : "No overlaps or clashes found",
    )
    .join("\n\n");
}
el("info").onclick = diagnostics;
function fitPanel() {
  if (walking()) return;
  const sheet = !el("panel").hidden && innerWidth <= 760 && innerHeight > 520;
  const c = camera === v.top ? v.top : v.orbit;
  const shift = sheet ? Math.round(el("panel").offsetHeight * 0.5) : 0;
  if (
    shift &&
    (!c.view?.enabled ||
      c.view.offsetY !== shift ||
      c.view.fullWidth !== innerWidth ||
      c.view.fullHeight !== innerHeight)
  )
    c.setViewOffset(innerWidth, innerHeight, 0, shift, innerWidth, innerHeight);
  else if (!shift && c.view?.enabled) c.clearViewOffset();
}
const tools = gestures(
  canvas,
  v,
  edit,
  list,
  () => {
    fitPanel();
    return camera;
  },
  () => mode,
);
const touch = matchMedia("(pointer:coarse)").matches;
function focusRoom() {
  const f = floors.find((f) => f.room.id === el("room").value);
  if (!f) return v.preset();
  const points = f.outlines.flat();
  const [x, z] = [0, 1].map((k) => {
    const values = points.map((p) => p[k]);
    const lo = Math.min(...values),
      hi = Math.max(...values);
    return { mid: (hi + lo) / 2, size: hi - lo };
  });
  v.preset(x.mid, z.mid, [x.size, z.size]);
}
let focused = "";
el("room").onchange = () => {
  if (!tools.leave()) {
    el("room").value = focused;
    return;
  }
  focused = el("room").value;
  tools.reset();
  focusRoom();
  for (const marker of markers.children)
    marker.visible = !focused || marker.name === focused;
  edit.select();
};
let planTop = false;
function setMode(m: string, top = planTop) {
  const changing = mode !== m;
  if (changing) edit.select();
  if (m !== "walk") planTop = top;
  document.body.dataset.mode = m;
  if (changing) tools.reset();
  controls.stop();
  el("hint").textContent =
    m === "walk"
      ? touch
        ? "Swipe to look around"
        : "Click to look around   ·   WASD to walk   ·   Esc to release"
      : m === "inspect"
        ? "Select a component for details"
        : top
          ? "Drag to pan · Zoom with wheel or pinch · Drag furniture to move"
          : touch
            ? "Drag furniture · Pinch to zoom"
            : "Drag to orbit   ·   Scroll to zoom   ·   Drag furniture to move";

  mode = m;
  camera = walking() ? v.eye : top ? v.top : v.orbit;
  v.controls.enabled = camera === v.orbit;
  v.planControls.enabled = camera === v.top;
  v.grid.visible = !walking();
  // Outer faces and cut walls lie outside the captured rooms.
  if (light) v.ambient.intensity = walking() ? 0.3 : 0.8;
  el("play").hidden = !walking();
  el("room").hidden = walking();
  document.querySelector("footer")!.hidden = walking();
  el("info").hidden = m !== "inspect";
  el("variant").disabled = walking();
  if (!walking()) {
    document.exitPointerLock?.();
    el("where").textContent = edit.state.variants[edit.state.active].name;
  }

  el("plan").setAttribute("aria-pressed", String(m === "plan"));
  el("editLabel").textContent = m === "plan" ? "Done editing" : "Edit layout";

  for (const id of ["walk", "plan", "inspect", "top", "orbit"])
    el(id).classList.toggle(
      "active",
      id === m || id === (top ? "top" : "orbit"),
    );
}
for (const id of ["plan", "inspect", "walk"])
  el(id).onclick = () => {
    const targetMode = id === "plan" && mode === "plan" ? "inspect" : id;
    if (mode !== targetMode) {
      const keep =
        id !== "walk" &&
        !walking() &&
        !el("panel").hidden &&
        !el("object").hidden
          ? edit.selected
          : undefined;
      setMode(targetMode);
      if (
        keep &&
        (targetMode === "inspect" || canEdit(keep.item) || keep.item.action)
      )
        edit.select(keep);
    }
  };
el("orbit").onclick = () => setMode(mode, false);
el("top").onclick = () => setMode(mode, true);
el("home").onclick = focusRoom;
el("restart").onclick = () => {
  controls.reset();
  sim.spawn();
};
el("use").onclick = () => edit.toggle(target, v.eye.position.clone());
el("shadow").checked = v.renderer.shadowMap.enabled;
el("shadow").onchange = () => {
  v.renderer.shadowMap.enabled = el("shadow").checked;
  v.renderer.shadowMap.needsUpdate = true;
  v.scene.traverse((o) => {
    if (o instanceof T.Mesh) o.material.needsUpdate = true;
  });
};
el("contact").checked = v.contact;
el("contact").onchange = () => {
  v.contact = el("contact").checked;
};
const aim = [
  [0, 0],
  ...[0.05, 0.1].flatMap((r) =>
    Array.from({ length: 6 }, (_, i) => [
      r * Math.cos((i * Math.PI) / 3),
      r * Math.sin((i * Math.PI) / 3),
    ]),
  ),
];
if (light) {
  v.scene.environmentIntensity = 0.45;
  v.renderer.toneMappingExposure = 0.62;
}
setMode("inspect");
// The scene is redrawn only after input or when something in it changes.
let fresh = 2,
  until = 0,
  drawn = "",
  placed = "";
function wake() {
  fresh = 2;
  until = performance.now() + 100;
}
for (const type of [
  "pointerdown",
  "pointermove",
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
  addEventListener(type, wake, { capture: true, passive: true });
document.addEventListener("visibilitychange", wake);
canvas.addEventListener("webglcontextrestored", wake);
let seen = edit.renderState;
let last = performance.now(),
  acc = 0,
  frames = 0,
  sample = last;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  const direction = controls.direction();
  while (acc >= step) {
    for (const e of list) e.sync(edit.renderState, step);
    if (walking()) sim.move(direction.x, direction.y);
    else sim.world.step();
    acc -= step;
  }
  const pos = sim.cameraPosition(
      acc / step,
      T.MathUtils.clamp(+el("height").value, 1, 2),
    ),
    room = roomAt(pos.x, pos.z);
  if (walking()) {
    v.eye.position.set(pos.x, pos.y, pos.z);
    v.eye.updateMatrixWorld();
    el("where").textContent = room;
  }
  for (const { g, item, room, light } of list) {
    const cut = item.cut;
    const sliced =
      !walking() &&
      cut &&
      (cut[1] ||
        (camera !== v.top &&
          new T.Vector3(...cut).dot(camera.position.clone().sub(g.position)) >
            0));
    g.visible =
      !g.userData.transient &&
      (walking() || !hidden.has(item.layer)) &&
      (walking() || !el("room").value || el("room").value === room.id) &&
      (!sliced || !!light);
    if (light)
      for (const child of g.children)
        if (child instanceof T.Mesh)
          child.visible = !sliced || (mode === "plan" && canEdit(item));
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
      wake();
    }
  }
  // Lamps and windows of the closest rooms. Larger homes exceed what a
  // graphics card can shade at once.
  const eye = walking() ? v.eye.position : v.controls.target;
  if (
    nearby.choose((room) =>
      focused && !walking()
        ? Number(room.id !== focused)
        : away(
            floors.find((f) => f.room === room)!,
            eye.x,
            eye.z,
          ),
    )
  )
    wake();
  camera.updateMatrixWorld();
  const sight = [
    ...camera.matrixWorld.elements,
    ...camera.projectionMatrix.elements,
  ]
    .map((n) => n.toFixed(5))
    .join();
  if (sight !== drawn || edit.renderState !== seen) wake();
  const poses = list
    .map(({ g }) => [...g.position, g.rotation.y].join())
    .join();
  if (poses !== placed || edit.renderState !== seen)
    light?.refresh(edit.renderState);
  else if (light?.settle(walking())) wake();
  placed = poses;
  drawn = sight;
  seen = edit.renderState;
  // Statistics measure continuous drawing.
  if (!el("stats").checked && fresh <= 0 && now > until) {
    frames = 0;
    sample = now;
    requestAnimationFrame(frame);
    return;
  }
  fresh--;
  if (walking() && !el("panel").hidden) {
    target = undefined;
    el("use").hidden = true;
  } else if (walking()) {
    // Small switches and handles count when the crosshair is just beside them.
    target = undefined;
    for (const [x, y] of aim) {
      const { hit, e } = tools.pick(x / v.eye.aspect, y);
      if (hit && hit.distance <= 2.4 && e?.item.action) {
        target = e;
        break;
      }
    }
    el("use").hidden = !target;
    if (target)
      el("use").textContent =
        (touch ? "" : "E · ") + edit.promptFor(target, true);
  }
  highlight.visible = !!edit.selected?.g.visible;
  if (edit.selected) highlight.box.setFromObject(edit.selected.g);
  markers.visible =
    mode === "inspect" && el("ports").checked && !hidden.has("Debug");
  debug.visible =
    mode === "inspect" && el("collisions").checked && !hidden.has("Debug");
  if (debug.visible) {
    debug.geometry.dispose();
    debug.geometry = new T.BufferGeometry().setAttribute(
      "position",
      new T.BufferAttribute(
        sim.world.debugRender(
          undefined,
          (c) => !focused || c.parent()?.userData === focused,
        ).vertices,
        3,
      ),
    );
  }
  if (!walking()) {
    fitPanel();
    if (edit.selected && !el("object").hidden)
      el("panel").classList.toggle(
        "left",
        highlight.box.getCenter(new T.Vector3()).project(camera).x > 0.15,
      );
  }
  v.render(camera);
  tools.paint();
  const pre = document.querySelector("pre")!;
  pre.hidden = !el("stats").checked;
  frames++;
  if (now - sample > 450) {
    const { render: r, memory: m } = v.renderer.info;
    pre.textContent = [
      Math.round((frames * 1000) / (now - sample)) +
        " FPS · " +
        ((now - sample) / frames).toFixed(1) +
        " ms",
      r.calls + " draw calls · " + r.triangles + " triangles",
      m.geometries + " geometries · " + m.textures + " textures",
      sim.world.bodies.len() +
        " bodies · " +
        (walking() ? room : el("room").value || "All rooms"),
      camera.position
        .toArray()
        .map((n) => n.toFixed(2))
        .join(" / "),
      edit.selected?.id ?? "–",
    ].join("\n");
    frames = 0;
    sample = now;
  }
  canvas.dataset.ready = "true";
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
el("previewScan").onclick = () => el("scanFile").click();
el("scanFile").onchange = async () => {
  const file = el("scanFile").files?.[0];
  if (file) {
    el("scanFile").value = "";
    const { preview } = await import("./scan");
    await preview(file);
  }
};
