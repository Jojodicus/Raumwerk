import * as T from "three";
import { LightProbeGridWebGL } from "three/addons/lighting/LightProbeGridWebGL.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Entity } from "./entities";
import type { State } from "../persistence/state";
import type { Lights } from "./lights";
// Light reflected between surfaces, stored on a grid of points in each room.
// Rooms are captured closed, so the result does not depend on the view, and as
// plain boxes merged into two meshes, so a capture takes milliseconds.
const spacing = 1,
  reach = 0.22,
  passes = 4,
  // Points captured in one frame while walking.
  portion = 12;
// Panes show a soft picture. Real daylight is far brighter.
const pane = new T.Color(0.86, 0.95, 1).multiplyScalar(4);
// White paint absorbs a fifth. Less saturation stands in for white balance.
function reflected(color: T.Color) {
  const grey = color.r * 0.21 + color.g * 0.72 + color.b * 0.07;
  return color
    .clone()
    .lerp(new T.Color(grey, grey, grey), 0.65)
    .multiplyScalar(0.8);
}
export function bounce(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  list: Entity[],
  state: State,
  ambient: T.Light,
  nearby: Lights,
) {
  // Long enough for saved open doors to arrive.
  for (const e of list) e.sync(state, 1);
  scene.updateMatrixWorld();
  const names = [...new Set(list.map((e) => e.room))];
  const rooms = names.map((room) => {
    const box = new T.Box3();
    for (const e of list)
      if (e.room === room && /^(floor|ceiling)/.test(e.item.id))
        box.expandByObject(e.g);
    return box;
  });
  const grids = rooms.map((room) => {
    // Cover door and window openings, but stop halfway into a shared wall.
    const box = room.clone().expandByScalar(reach);
    for (const other of rooms)
      for (const axis of ["x", "z"] as const) {
        const after = (room.max[axis] + other.min[axis]) / 2,
          before = (room.min[axis] + other.max[axis]) / 2;
        if (other.min[axis] >= room.max[axis])
          box.max[axis] = Math.min(box.max[axis], after);
        if (other.max[axis] <= room.min[axis])
          box.min[axis] = Math.max(box.min[axis], before);
      }
    const size = box.getSize(new T.Vector3());
    const count = size
      .toArray()
      .map((n) => T.MathUtils.clamp(Math.round(n / spacing), 2, 12));
    const grid = new LightProbeGridWebGL(...size.toArray(), ...count);
    box.getCenter(grid.position);
    scene.add(grid);
    return grid;
  });
  const lit = new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshLambertMaterial({
        vertexColors: true,
        shadowSide: T.FrontSide,
      }),
    ),
    glowing = new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshBasicMaterial({ vertexColors: true }),
    );
  lit.castShadow = lit.receiveShadow = true;
  lit.visible = glowing.visible = false;
  lit.frustumCulled = glowing.frustumCulled = false;
  scene.add(lit, glowing);
  const boxes = new WeakMap<T.Mesh, T.BufferGeometry>();
  function solid(mesh: T.Mesh, color: T.Color, outlined: boolean) {
    if (outlined && !boxes.has(mesh)) {
      // Sloped walls keep their shape. Boxes would fill the room.
      const g = mesh.geometry.clone();
      g.deleteAttribute("uv");
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      boxes.set(mesh, g);
    }
    if (!boxes.has(mesh)) {
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!,
        size = box.getSize(new T.Vector3()),
        centre = box.getCenter(new T.Vector3());
      const g = new T.BoxGeometry(...size.toArray());
      g.translate(...centre.toArray());
      g.deleteAttribute("uv");
      boxes.set(mesh, g);
    }
    const g = boxes.get(mesh)!.clone().applyMatrix4(mesh.matrixWorld);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    return g.setAttribute("color", new T.BufferAttribute(colors, 3));
  }
  function rebuild() {
    const surfaces: T.BufferGeometry[] = [],
      sources: T.BufferGeometry[] = [];
    for (const { g, item } of list)
      item.parts.forEach((part, i) => {
        const mesh = g.children[i] as T.Mesh<
          T.BufferGeometry,
          T.MeshStandardMaterial
        >;
        if (
          g.userData.transient ||
          mesh.userData.transient ||
          part.shape === "leaf" ||
          part.shape === "tube" ||
          part.surface === "glass" ||
          part.surface === "mirror"
        )
          return;
        const { color, map, emissive } = mesh.material;
        if (part.surface === "sky")
          sources.push(solid(mesh, pane, !!part.outline));
        else if (emissive.getHex())
          sources.push(solid(mesh, emissive, !!part.outline));
        else
          surfaces.push(
            // Parquet keeps its color in the picture.
            solid(
              mesh,
              reflected(
                map?.repeat.x !== 1 && map ? new T.Color(part.color) : color,
              ),
              !!part.outline,
            ),
          );
      });
    for (const [mesh, parts] of [
      [lit, surfaces],
      [glowing, sources],
    ] as const) {
      mesh.geometry.dispose();
      mesh.geometry = parts.length
        ? mergeGeometries(parts)
        : new T.BufferGeometry();
    }
  }
  function capture(
    targets: typeof grids,
    closed: boolean,
    options: {
      bounces?: number;
      pass?: number;
      start?: number;
      count?: number;
    },
  ) {
    const hidden: T.Object3D[] = [];
    const shown = list.map((e) => e.g.visible);
    for (const { g } of list) {
      g.visible = true;
      for (const c of g.children)
        if (c instanceof T.Mesh && c.visible) {
          c.visible = false;
          hidden.push(c);
        }
    }
    const { environmentIntensity } = scene,
      { intensity } = ambient;
    scene.environmentIntensity = ambient.intensity = 0;
    lit.visible = glowing.visible = true;
    for (const grid of targets) {
      const own = grids.indexOf(grid);
      nearby.during(
        (room) =>
          rooms[names.indexOf(room)].distanceToPoint(grid.position) +
          Number(room !== names[own]),
        closed,
        () => grid.bake(renderer, scene, { near: 0.02, far: 20, ...options }),
      );
    }
    lit.visible = glowing.visible = false;
    scene.environmentIntensity = environmentIntensity;
    ambient.intensity = intensity;
    for (const c of hidden) c.visible = true;
    list.forEach((e, i) => (e.g.visible = shown[i]));
  }
  // What a room reflects. Doors swing too briefly to matter.
  const describe = (i: number, s: State) =>
    list
      .filter((e) => e.room === names[i] && e.item.action !== "door")
      .map(({ g, id }) =>
        [
          ...g.position,
          g.rotation.y,
          s.variants[s.active].edits[id]?.color,
          g.children.some((c) => c instanceof T.PointLight && c.intensity > 0),
        ].join(),
      )
      .join();
  let known = grids.map((_, i) => describe(i, state));
  const queue: { room: number; pass: number; start: number }[] = [];
  let built = false;
  rebuild();
  capture(grids, false, { bounces: 0 });
  return {
    grids: grids.map((object, i) => ({ object, room: names[i] })),
    // Call after anything moved, changed color or was switched.
    refresh(s: State) {
      const now = grids.map((_, i) => describe(i, s));
      now.forEach((text, room) => {
        if (text === known[room]) return;
        for (let i = queue.length; i--;)
          if (queue[i].room === room) queue.splice(i, 1);
        for (let pass = 1; pass <= passes; pass++)
          queue.push({ room, pass, start: 0 });
        built = false;
      });
      known = now;
    },
    // Captures part of a room and returns whether more remains. Each pass
    // starts from the stored light, so repeated passes settle on the result.
    settle(closed: boolean) {
      const job = queue[0];
      if (!job) return false;
      if (!built) {
        scene.updateMatrixWorld();
        rebuild();
        built = true;
      }
      const { x, y, z } = grids[job.room].resolution,
        total = x * y * z,
        // Open ceilings need extra shadows, so whole rooms are cheaper there.
        count = closed ? Math.min(portion, total - job.start) : total;
      if (!closed) job.start = 0;
      capture([grids[job.room]], closed, {
        pass: job.pass,
        start: job.start,
        count,
      });
      job.start += count;
      if (job.start >= total) queue.shift();
      return true;
    },
  };
}
