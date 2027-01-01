import * as T from "three";
import type { view } from "../rendering/view";
import { wake } from "./ui";
export type View = "top" | "orbit" | "walk";
// What a camera shows: the visible height at a focus point.
type Pose = {
  focus: T.Vector3;
  height: number;
  fov: number;
  turn: T.Quaternion;
};
const rad = T.MathUtils.degToRad;
const extent = (distance: number, fov: number) =>
  2 * distance * Math.tan(rad(fov) / 2);
// Pixels covered by the bars around the canvas.
function insets() {
  const small = innerWidth <= 760,
    flat = innerHeight <= 520;
  return {
    top: flat ? 64 : innerWidth < 1240 ? 120 : 76,
    bottom: flat ? 72 : 112,
    side: small ? 14 : 48,
    // The open list of notes takes one side.
    list:
      !small && !flat && document.body.classList.contains("reading") ? 340 : 0,
  };
}
export function cameras(v: ReturnType<typeof view>) {
  const flight = new T.PerspectiveCamera();
  let view: View = "orbit",
    trip:
      | {
          from: Pose;
          to: () => Pose;
          start: number;
          duration: number;
          at: Pose;
        }
      | undefined;
  // Keeps following the window size until the user moves the camera.
  let framed: T.Vector3[] | undefined;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  for (const c of [v.controls, v.planControls]) {
    // A plain click also starts and ends a gesture.
    let held = false;
    c.addEventListener("start", () => (held = true));
    c.addEventListener("end", () => (held = false));
    c.addEventListener("change", () => {
      if (held) framed = undefined;
    });
    c.enableDamping = v.fast && !reduced.matches;
    c.dampingFactor = 0.14;
  }
  const of = (w: View) =>
    w === "walk" ? v.eye : w === "top" ? v.top : v.orbit;
  function pose(w: View): Pose {
    if (w === "top")
      return {
        focus: v.planControls.target.clone().setY(0),
        height: (v.top.top - v.top.bottom) / v.top.zoom,
        fov: 10,
        turn: v.top.quaternion.clone(),
      };
    const c = of(w) as T.PerspectiveCamera,
      ahead = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
    const distance =
      w === "walk" ? 1.5 : c.position.distanceTo(v.controls.target);
    return {
      focus: c.position.clone().addScaledVector(ahead, distance),
      height: extent(distance, c.fov),
      fov: c.fov,
      turn: c.quaternion.clone(),
    };
  }
  function aimTop(x: number, z: number, height: number) {
    v.top.zoom = (v.top.top - v.top.bottom) / height;
    v.top.updateProjectionMatrix();
    v.top.up.set(0, 0, -1);
    v.top.position.set(x, 14, z);
    v.planControls.target.set(x, 0, z);
    v.planControls.update();
    v.top.updateMatrixWorld();
  }
  function aimOrbit(focus: T.Vector3, height: number, back?: T.Vector3) {
    const dir =
      back ?? v.orbit.position.clone().sub(v.controls.target).normalize();
    v.controls.target.copy(focus);
    v.orbit.position
      .copy(focus)
      .addScaledVector(dir, height / extent(1, v.orbit.fov));
    v.controls.update();
    v.orbit.updateMatrixWorld();
  }
  // Fits points between the bars, for both overview cameras.
  function fit(points: T.Vector3[]) {
    const { top, bottom, side, list } = insets();
    const free = [
      Math.max(0.3, 1 - (2 * side + list) / innerWidth),
      Math.max(0.3, 1 - (top + bottom) / innerHeight),
    ];
    // Shift of the free area from the middle, in visible heights.
    const lift = (bottom - top) / 2 / innerHeight,
      aside = list / 2 / innerHeight;
    const box = new T.Box3().setFromPoints(points),
      size = box.getSize(new T.Vector3()),
      middle = box.getCenter(new T.Vector3());
    const aspect = innerWidth / innerHeight;
    const height = Math.max(size.z / free[1], size.x / aspect / free[0]);
    aimTop(middle.x + aside * height, middle.z + lift * height, height);
    const back = new T.Vector3(3.5, 9, 11).normalize();
    const right = new T.Vector3(0, 1, 0).cross(back).normalize(),
      up = back.clone().cross(right);
    const slope = Math.tan(rad(v.orbit.fov) / 2);
    const focus = middle.clone();
    let distance = 1;
    for (let i = 0; i < 6; i++) {
      const local = points.map((p) => {
        const d = p.clone().sub(focus);
        return [d.dot(right), d.dot(up), d.dot(back)];
      });
      distance = Math.max(
        ...local.map(
          ([x, y, z]) =>
            z +
            Math.max(
              Math.abs(x) / (slope * aspect * free[0]),
              Math.abs(y) / (slope * free[1]),
            ),
        ),
      );
      for (const [k, axis] of [right, up].entries()) {
        const seen = local.map((l) => l[k] / (distance - l[2]));
        focus.addScaledVector(
          axis,
          ((Math.min(...seen) + Math.max(...seen)) / 2) * distance,
        );
      }
    }
    const tall = extent(distance, v.orbit.fov);
    focus
      .addScaledVector(up, -lift * tall)
      .addScaledVector(right, aside * tall);
    aimOrbit(focus, tall, back);
  }
  // Where the camera is now, also halfway through a flight.
  const here = () => trip?.at ?? pose(view);
  function fly(from: Pose) {
    const target = view;
    const still = !v.fast || reduced.matches;
    trip = {
      from,
      to: () => pose(target),
      start: performance.now(),
      duration: still ? 0 : 620,
      at: from,
    };
    enable();
    wake();
  }
  function enable() {
    v.controls.enabled = view === "orbit" && !trip;
    v.planControls.enabled = view === "top" && !trip;
  }
  enable();
  addEventListener("resize", () => {
    v.resize();
    if (framed) fit(framed);
  });
  return {
    get view() {
      return view;
    },
    get flying() {
      return !!trip;
    },
    // Standing in a room, not on the way there.
    get inside() {
      return view === "walk" && !trip;
    },
    current(): T.PerspectiveCamera | T.OrthographicCamera {
      return trip ? flight : of(view);
    },
    frame(points: T.Vector3[], animate = true) {
      const from = here();
      framed = points;
      fit(points);
      if (animate && view !== "walk") fly(from);
    },
    // Pixels per metre on the plan.
    get scale() {
      return innerHeight / pose("top").height;
    },
    // Moves to a point without changing the distance much.
    visit(point: T.Vector3, height = 5) {
      const from = here();
      framed = undefined;
      if (view === "top")
        aimTop(point.x, point.z, Math.min(height, from.height));
      else if (view === "orbit") aimOrbit(point, Math.min(height, from.height));
      fly(from);
    },
    // Moves the picture by pixels, measured where the point is.
    push(point: T.Vector3, dx: number, dy: number) {
      const from = here();
      framed = undefined;
      if (view === "top") {
        const m = from.height / innerHeight;
        aimTop(from.focus.x - dx * m, from.focus.z - dy * m, from.height);
      } else if (view === "orbit") {
        const { quaternion, position, fov } = v.orbit,
          axis = (x: number, y: number, z: number) =>
            new T.Vector3(x, y, z).applyQuaternion(quaternion);
        const depth = point
            .clone()
            .sub(position)
            .dot(axis(0, 0, -1)),
          m = extent(depth, fov) / innerHeight;
        aimOrbit(
          v.controls.target.clone().add(axis(-dx * m, dy * m, 0)),
          extent(position.distanceTo(v.controls.target), fov),
        );
      }
      fly(from);
    },
    // Closer to the selection, or to the middle without one.
    zoom(factor: number, at?: T.Vector3) {
      const from = here();
      framed = undefined;
      if (at && factor < 1)
        from.focus.lerp(at.clone().setY(from.focus.y), 1 - factor);
      const height = T.MathUtils.clamp(from.height * factor, 0.6, 40);
      if (view === "top") aimTop(from.focus.x, from.focus.z, height);
      else if (view === "orbit") aimOrbit(from.focus, height);
      fly(from);
    },
    // The walking camera has to stand at its destination beforehand.
    go(next: View, animate = true) {
      const from = here();
      if (next !== "walk" && view !== "walk" && next !== view && !framed) {
        if (next === "top") aimTop(from.focus.x, from.focus.z, from.height);
        else aimOrbit(from.focus.clone().setY(0.4), from.height);
      }
      view = next;
      if (animate) return fly(from);
      trip = undefined;
      enable();
    },
    // Input during a flight belongs to its destination.
    land() {
      if (trip) trip.duration = 0;
      this.update(performance.now());
    },
    pose: here,
    // Advances a running flight. Returns its progress.
    update(now: number) {
      if (!trip) {
        if (view === "orbit") v.controls.update();
        if (view === "top") v.planControls.update();
        return 1;
      }
      const t = trip.duration
        ? T.MathUtils.clamp((now - trip.start) / trip.duration, 0, 1)
        : 1;
      if (t >= 1) {
        trip = undefined;
        enable();
        wake();
        return 1;
      }
      wake();
      const k = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      const { from } = trip,
        to = trip.to();
      // Heights and angles change by ratio, which keeps the speed even.
      flight.fov = from.fov * (to.fov / from.fov) ** k;
      const height = from.height * (to.height / from.height) ** k;
      const distance = height / extent(1, flight.fov);
      const focus = from.focus.clone().lerp(to.focus, k);
      flight.quaternion.slerpQuaternions(from.turn, to.turn, k);
      const turn = flight.quaternion.clone();
      trip.at = { focus, height, fov: flight.fov, turn };
      flight.position
        .set(0, 0, distance)
        .applyQuaternion(flight.quaternion)
        .add(focus);
      flight.aspect = innerWidth / innerHeight;
      flight.near = Math.max(0.05, distance - 40);
      flight.far = distance + 80;
      flight.updateProjectionMatrix();
      flight.updateMatrixWorld();
      return k;
    },
    save: () => ({
      view,
      top: [
        v.planControls.target.x,
        v.planControls.target.z,
        pose("top").height,
      ],
      orbit: [...v.orbit.position, ...v.controls.target],
    }),
    restore(s: { view: View; top: number[]; orbit: number[] }) {
      framed = undefined;
      trip = undefined;
      ({ view } = s);
      enable();
      aimTop(s.top[0], s.top[1], s.top[2]);
      v.orbit.position.fromArray(s.orbit);
      v.controls.target.fromArray(s.orbit, 3);
      v.controls.update();
    },
  };
}
export type Cameras = ReturnType<typeof cameras>;
