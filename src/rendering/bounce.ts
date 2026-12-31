import * as T from "three";
import { LightProbeGridWebGL } from "three/addons/lighting/LightProbeGridWebGL.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Entity } from "./entities";
import type { State } from "../persistence/state";
// Light reflected between surfaces, stored on a grid of points in each room.
// Rooms are captured closed, so the result does not depend on the view, and as
// plain boxes merged into two meshes, so a capture takes milliseconds.
const spacing = 1,
  reach = 0.22,
  passes = 4;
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
) {
  // Long enough for saved open doors to arrive.
  for (const e of list) e.sync(state, 1);
  scene.updateMatrixWorld();
  const rooms = [...new Set(list.map((e) => e.room))].map((room) => {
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
  const boxes = new Map<T.Mesh, T.BufferGeometry>();
  function solid(mesh: T.Mesh, color: T.Color) {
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
          part.shape === "leaf" ||
          part.shape === "tube" ||
          part.surface === "glass" ||
          part.surface === "mirror"
        )
          return;
        const { color, map, emissive } = mesh.material;
        if (part.surface === "sky") sources.push(solid(mesh, pane));
        else if (emissive.getHex()) sources.push(solid(mesh, emissive));
        else
          surfaces.push(
            // Parquet keeps its color in the picture.
            solid(
              mesh,
              reflected(
                map?.repeat.x !== 1 && map ? new T.Color(part.color) : color,
              ),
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
  let left = 0;
  function capture(targets: typeof grids, options: object) {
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
    for (const grid of targets)
      grid.bake(renderer, scene, { near: 0.02, far: 20, ...options });
    lit.visible = glowing.visible = false;
    scene.environmentIntensity = environmentIntensity;
    ambient.intensity = intensity;
    for (const c of hidden) c.visible = true;
    list.forEach((e, i) => (e.g.visible = shown[i]));
    renderer.shadowMap.needsUpdate = true;
  }
  rebuild();
  capture(grids, { bounces: 0 });
  return {
    // Call after anything moved, changed color or was switched.
    refresh() {
      left = passes * grids.length;
    },
    // Captures one room and returns whether more remain. Each pass starts from
    // the stored light, so repeated passes settle on the new result.
    settle() {
      if (!left) return false;
      if (left % grids.length === 0) {
        scene.updateMatrixWorld();
        rebuild();
      }
      capture([grids[left-- % grids.length]], { pass: 1 });
      return true;
    },
  };
}
