import { MathUtils, Vector2, Vector3, type PerspectiveCamera } from "three";
import type { physics } from "../physics/world";
import { reach } from "../core/space";
import { away, floors } from "../rooms/assembly";
import { typing, wake } from "./ui";
type Spot = { x: number; z: number; yaw: number; pitch: number };
const facing = (yaw: number) => [-Math.sin(yaw), 0, -Math.cos(yaw)];
const towards = (x: number, z: number) => Math.atan2(-x, -z);
// Walking view: look by dragging or with a captured mouse, click the floor to
// go there, or use the keys.
export function walker(
  eye: PerspectiveCamera,
  sim: Awaited<ReturnType<typeof physics>>,
  active: () => boolean,
  start: { x: number; z: number; yaw: number; pitch?: number },
  // Shortcuts that come before a step.
  taken: (e: KeyboardEvent) => boolean,
) {
  let { yaw } = start,
    pitch = start.pitch ?? 0;
  let rolling = 0;
  const keys = new Set<string>();
  let glide:
    { from: Vector2; to: Vector2; start: number; ms: number } | undefined;
  const moves = /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/,
    lowers = /^(Control(Left|Right)|KeyC)$/;
  // Crouching lasts while the key is held. A tap keeps it until the next one.
  let crouched = false,
    low = 0,
    sinking = false,
    lowered: { at: number; was: boolean } | undefined;
  addEventListener("keydown", (e) => {
    if (
      !active() ||
      typing(e.target) ||
      document.querySelector("dialog[open]") ||
      e.metaKey ||
      e.altKey
    )
      return;
    if (e.key === "Shift") {
      keys.add(e.code);
      return;
    }
    if (lowers.test(e.code) && (e.code !== "KeyC" || !e.ctrlKey)) {
      if (e.repeat || lowered) return;
      lowered = { at: performance.now(), was: crouched };
      crouched = true;
      keys.add(e.code);
      return;
    }
    if (!moves.test(e.code) || taken(e)) {
      // Ctrl was part of a shortcut.
      if (e.ctrlKey && lowered && e.code !== "KeyE") {
        crouched = lowered.was;
        lowered = undefined;
      }
      return;
    }
    e.preventDefault();
    if (glide) {
      const { x, z } = position();
      glide = undefined;
      stand(x, z);
    }
    keys.add(e.code);
  });
  addEventListener("keyup", (e) => {
    keys.delete(e.code);
    if (!lowers.test(e.code) || !lowered) return;
    const tapped = performance.now() - lowered.at < 250;
    crouched = tapped && !lowered.was;
    lowered = undefined;
    wake();
  });
  function release() {
    keys.clear();
    if (lowered) crouched = false;
    lowered = undefined;
  }
  addEventListener("blur", release);
  // Browsers close the tab on Ctrl+W and do not let a page prevent it. They
  // ask first.
  addEventListener("beforeunload", (e) => {
    if (active() && held("ControlLeft", "ControlRight")) e.preventDefault();
  });
  const held = (...codes: string[]) =>
    Number(codes.some((code) => keys.has(code)));
  function position() {
    if (!glide) {
      const p = sim.position();
      return { x: p.x, z: p.z };
    }
    const t = Math.min(1, (performance.now() - glide.start) / glide.ms),
      k = t * t * (3 - 2 * t);
    const p = glide.from.clone().lerp(glide.to, k);
    return { x: p.x, z: p.y };
  }
  function stand(x: number, z: number) {
    const spot = sim.standing(x, z);
    if (spot) sim.spawn(spot.x, spot.z);
    return !!spot;
  }
  const sight = (x: number, z: number, angle: number, limit?: number) =>
    sim.sight([x, 1.3, z], facing(angle), limit);
  // Average depth of view across the field of view. A window is not a view into
  // the room, so its walls count even where they are open.
  type Outlines = (typeof floors)[number]["outlines"];
  const openness = (x: number, z: number, angle: number, outlines: Outlines) =>
    [-0.5, -0.25, 0, 0.25, 0.5].reduce((sum, turn) => {
      const [dx, , dz] = facing(angle + turn),
        wall = reach(outlines, [x, z], [dx, dz]) || 0;
      return sum + Math.min(7, wall, sight(x, z, angle + turn)) / 5;
    }, 0);
  function outlook(
    x: number,
    z: number,
    { outlines } = floors.reduce((a, f) =>
      away(f, x, z) < away(a, x, z) ? f : a,
    ),
  ) {
    const angles = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
    const views = angles.map((a) => openness(x, z, a, outlines));
    return angles[views.indexOf(Math.max(...views))];
  }
  // Where a photographer would stand: the widest view across a room, or a
  // clear look at one object.
  function viewpoint(room: string, subject?: Vector3): Spot | undefined {
    const floor = floors.find((f) => f.room.id === room)!;
    const points = floor.outlines.flat();
    const [xs, zs] = [0, 1].map((k) => points.map((p) => p[k]));
    const centre = [xs, zs].map((v) => (Math.min(...v) + Math.max(...v)) / 2);
    const aim = subject ? [subject.x, subject.z] : centre;
    let best: Spot | undefined,
      most = -Infinity;
    const pace = subject ? 0.35 : 0.5;
    for (let x = Math.min(...xs) + 0.3; x < Math.max(...xs); x += pace)
      for (let z = Math.min(...zs) + 0.3; z < Math.max(...zs); z += pace) {
        if (away(floor, x, z) > 0) continue;
        const [dx, dz] = [aim[0] - x, aim[1] - z],
          distance = Math.hypot(dx, dz),
          centred = towards(dx, dz);
        if (distance < 0.5 || !sim.standing(x, z, 0)) continue;
        const angle = subject ? centred : outlook(x, z, floor);
        // Glass counts as an obstacle, so nobody starts in the shower.
        const cut = Math.min(
          0,
          sight(x, z, centred, distance) - distance + 0.1,
        );
        const score = subject
          ? -Math.abs(distance - 2.4) + Math.min(0, cut + 0.8) * 3
          : openness(x, z, angle, floor.outlines) + (cut < 0 ? -3 : 0);
        if (score <= most) continue;
        most = score;
        best = {
          x,
          z,
          yaw: angle,
          pitch: subject
            ? MathUtils.clamp(Math.atan2(subject.y - 1.65, distance), -0.7, 0.4)
            : -0.1,
        };
      }
    return best;
  }
  return {
    get yaw() {
      return yaw;
    },
    get pitch() {
      return pitch;
    },
    position,
    viewpoint,
    // The scene follows the pointer, as in street level maps.
    look(dx: number, dy: number) {
      const scale = MathUtils.degToRad(eye.fov) / innerHeight;
      yaw += dx * scale * 1.35;
      pitch = MathUtils.clamp(pitch + dy * scale * 1.35, -1.4, 1.4);
    },
    // Metres ahead or back, for the wheel. Walls stop it like any other step.
    roll(by: number) {
      rolling = MathUtils.clamp(rolling + by, -1.2, 1.2);
      wake();
    },
    // Appears at a point. Turns to the open side unless told otherwise.
    arrive(x: number, z: number, view?: Partial<Spot>) {
      release();
      rolling = 0;
      glide = undefined;
      if (!stand(x, z)) return false;
      yaw = view?.yaw ?? outlook(x, z);
      pitch = view?.pitch ?? -0.1;
      wake();
      return true;
    },
    // Moves to a visible point on the floor.
    goTo(x: number, z: number) {
      const spot = sim.standing(x, z);
      if (!spot) return false;
      const from = position(),
        length = Math.hypot(spot.x - from.x, spot.z - from.z);
      glide = {
        from: new Vector2(from.x, from.z),
        to: new Vector2(spot.x, spot.z),
        start: performance.now(),
        ms: MathUtils.clamp(length * 260, 280, 1100),
      };
      wake();
      return true;
    },
    stop() {
      release();
      crouched = false;
      low = 0;
      sinking = false;
      if (glide) stand(glide.to.x, glide.to.y);
      glide = undefined;
    },
    // One fixed simulation step.
    step(dt: number) {
      if (glide) return;
      const down = sim.crouch(crouched);
      low = MathUtils.clamp(low + (down ? dt : -dt) / 0.15, 0, 1);
      sinking = low !== Number(down);
      const pace = down ? 1.1 : held("ShiftLeft", "ShiftRight") ? 4 : 2.15;
      yaw += (held("ArrowLeft") - held("ArrowRight")) * dt * 1.9;
      const d = new Vector2(
        held("KeyD") - held("KeyA"),
        held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp"),
      )
        .clampLength(0, 1)
        .rotateAround(new Vector2(), -yaw)
        .multiplyScalar(pace);
      if (rolling) {
        const [x, , z] = facing(yaw),
          push = MathUtils.clamp(rolling / dt, -3, 3);
        rolling = Math.abs(rolling) < 0.01 ? 0 : rolling - push * dt;
        d.set(d.x + x * push, d.y + z * push);
      }
      sim.move(d.x, d.y);
    },
    // Places the camera for this frame.
    paint(alpha: number, upright: number) {
      const height = MathUtils.lerp(upright, Math.min(0.9, upright), low);
      if (glide && performance.now() >= glide.start + glide.ms) {
        const { to } = glide;
        glide = undefined;
        sim.spawn(to.x, to.y);
      }
      if (glide) {
        const { x, z } = position();
        eye.position.set(x, height, z);
        wake();
      } else {
        const p = sim.cameraPosition(alpha, height);
        eye.position.set(p.x, p.y, p.z);
      }
      if (keys.size || rolling || sinking) wake();
      eye.rotation.set(pitch, yaw, 0, "YXZ");
      eye.updateMatrixWorld();
    },
  };
}
export type Walker = ReturnType<typeof walker>;
