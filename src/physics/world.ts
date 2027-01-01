import R from "@dimforge/rapier3d-compat";
import {
  corners,
  transform,
  type Pose,
  type Part,
  type V,
} from "../core/model.ts";
export const step = 1 / 60;
export const vector = ([x, y, z]: number[]) => ({ x, y, z });
export function colliderPose(pose: Pose, b: Part) {
  const sy = Math.sin(pose.yaw / 2),
    cy = Math.cos(pose.yaw / 2),
    sz = Math.sin((b.tilt ?? 0) / 2),
    cz = Math.cos((b.tilt ?? 0) / 2);
  return {
    position: vector(transform(pose, b.offset)),
    rotation: {
      x: sy * sz,
      y: sy * cz,
      z: cy * sz,
      w: cy * cz,
    },
  };
}
type Owner = { room: string; id: string };
export async function physics(start = { x: 2.95, z: 2 }) {
  await R.init();
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = step;
  function add(b: Part, moving = false, owner?: Owner) {
    const [x, y, z] = b.size;
    const body = world.createRigidBody(
      moving
        ? R.RigidBodyDesc.kinematicPositionBased()
        : R.RigidBodyDesc.fixed(),
    );
    body.userData = owner;
    const collider = world.createCollider(
      b.outline
        ? R.ColliderDesc.convexHull(new Float32Array(corners(b).flat()))!
        : b.round
          ? R.ColliderDesc.cylinder(y / 2, x / 2)
          : R.ColliderDesc.cuboid(x / 2, y / 2, z / 2),
      body,
    );
    let dimensions = "1,1,1",
      part = b;
    const sync = (pose: Pose, enabled: boolean, scale?: V) => {
      const key = scale?.join() ?? "1,1,1";
      if (dimensions !== key) {
        const [u, v, w] = scale ?? [1, 1, 1];
        part = {
          ...b,
          offset: [b.offset[0] * u, b.offset[1] * v, b.offset[2] * w],
        };
        if (b.round && u === w)
          collider.setShape(new R.Cylinder((y * v) / 2, (x * u) / 2));
        else if (b.round || b.outline) {
          const pts = b.outline
            ? corners(b)
            : Array.from({ length: 48 }, (_, i) => [
                (Math.cos((i * Math.PI) / 12) * x) / 2,
                i < 24 ? y / 2 : -y / 2,
                (Math.sin((i * Math.PI) / 12) * z) / 2,
              ]);
          collider.setShape(
            new R.ConvexPolyhedron(
              new Float32Array(
                pts.flatMap(([a, c, d]) => [a * u, c * v, d * w]),
              ),
            ),
          );
        } else
          collider.setShape(
            new R.Cuboid((x * u) / 2, (y * v) / 2, (z * w) / 2),
          );
        dimensions = key;
      }
      const { position, rotation } = colliderPose(pose, part);
      collider.setEnabled(enabled);
      body.setTranslation(position, true);
      body.setRotation(rotation, true);
    };
    return Object.assign(sync, {
      collider,
      dispose: () => world.removeRigidBody(body),
    });
  }
  const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
  const halfHeight = 0.62,
    lowHalf = 0.26,
    radius = 0.24,
    clearance = 0.01;
  const tall = halfHeight + radius + clearance;
  // Of the body as it is now, upright or crouched.
  let centreHeight = tall;
  const player = world.createCollider(
    R.ColliderDesc.capsule(halfHeight, radius),
    body,
  );
  const controller = world.createCharacterController(clearance);
  controller.setNormalNudgeFactor(0.003);
  controller.enableAutostep(0.16, 0.18, true);
  controller.enableSnapToGround(0.15);
  // Rapier nudges the capsule away from contacts on alternating ticks.
  // Read the support surface within the contact margin for the eye anchor.
  function support() {
    const p = body.translation();
    const ray = new R.Ray(p, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(
      ray,
      centreHeight + clearance,
      true,
      undefined,
      undefined,
      player,
    );
    const distance =
      hit && Math.abs(hit.timeOfImpact - centreHeight) <= clearance
        ? hit.timeOfImpact
        : centreHeight;
    return { x: p.x, y: p.y - distance, z: p.z };
  }
  let previous: ReturnType<typeof support>, current: ReturnType<typeof support>;
  function cameraPosition(alpha: number, eyeHeight: number) {
    return {
      x: previous.x + (current.x - previous.x) * alpha,
      y: previous.y + (current.y - previous.y) * alpha + eyeHeight,
      z: previous.z + (current.z - previous.z) * alpha,
    };
  }
  // Hidden objects do not block the way.
  const hidden = new Set<string>();
  const ownerOf = (c: R.Collider) => c.parent()?.userData as Owner | undefined;
  const solid = (c: R.Collider) => !hidden.has(ownerOf(c)?.id ?? "");
  const upright = { x: 0, y: 0, z: 0, w: 1 };
  // Slightly raised and slimmer than the body to ignore floors and light contact.
  const probe = new R.Capsule(halfHeight, radius - 0.03);
  function free(x: number, z: number, y = 0) {
    return !world.intersectionWithShape(
      { x, y: y + tall + 0.06, z },
      upright,
      probe,
      undefined,
      undefined,
      player,
      undefined,
      solid,
    );
  }
  // Closest place to stand around a point.
  function standing(x: number, z: number, within = 0.9) {
    for (let r = 0; r <= within; r += 0.1)
      for (let i = 0; i < Math.max(1, r * 60); i++) {
        const a = (i * 2 * Math.PI) / Math.max(1, r * 60);
        const p = { x: x + r * Math.cos(a), z: z + r * Math.sin(a) };
        if (free(p.x, p.z)) return p;
      }
  }
  // Unobstructed distance from a point.
  function sight(from: number[], direction: number[], limit = 12) {
    const hit = world.castRay(
      new R.Ray(vector(from), vector(direction)),
      limit,
      true,
      undefined,
      undefined,
      player,
      undefined,
      solid,
    );
    return hit?.timeOfImpact ?? limit;
  }
  // First foreign object that these colliders reach into by more than 15 mm.
  function clash(colliders: R.Collider[], family: Set<string>) {
    for (const c of colliders) {
      if (!c.isEnabled()) continue;
      // Queries must not call back into the world.
      const near: R.Collider[] = [];
      world.intersectionsWithShape(
        c.translation(),
        c.rotation(),
        c.shape,
        (other) => near.push(other) > 0,
        undefined,
        undefined,
        player,
        undefined,
        solid,
      );
      for (const other of near) {
        const id = ownerOf(other)?.id;
        if (!id || family.has(id)) continue;
        if ((c.contactCollider(other, 0)?.distance ?? 0) < -0.015) return id;
      }
    }
  }
  let vy = 0;
  function resize(low: boolean) {
    const { x, y, z } = body.translation(),
      next = (low ? lowHalf : halfHeight) + radius + clearance;
    player.setShape(new R.Capsule(low ? lowHalf : halfHeight, radius));
    body.setTranslation({ x, y: y + next - centreHeight, z }, true);
    world.propagateModifiedBodyPositionsToColliders();
    centreHeight = next;
  }
  // Tells whether the body is low. Without headroom it stays so.
  function crouch(low: boolean) {
    const was = centreHeight < tall;
    if (low === was) return was;
    if (!low && !free(current.x, current.z, current.y)) return true;
    resize(low);
    return low;
  }
  function spawn(x = start.x, z = start.z) {
    if (centreHeight < tall) resize(false);
    body.setTranslation({ x, y: centreHeight + clearance, z }, true);
    vy = 0;
    world.step();
    previous = current = support();
  }
  spawn();
  function move(x: number, z: number) {
    vy = Math.max(-10, vy - 9.81 * step);
    controller.computeColliderMovement(
      player,
      { x: x * step, y: vy * step, z: z * step },
      undefined,
      undefined,
      solid,
    );
    const d = controller.computedMovement(),
      p = body.translation();
    if (controller.computedGrounded()) vy = 0;
    body.setNextKinematicTranslation({
      x: p.x + d.x,
      y: p.y + d.y,
      z: p.z + d.z,
    });
    world.step();
    previous = current;
    current = support();
    if (body.translation().y < -3) spawn();
  }
  return {
    world,
    add,
    move,
    crouch,
    spawn,
    cameraPosition,
    hidden,
    standing,
    sight,
    clash,
    position: () => body.translation(),
  };
}
