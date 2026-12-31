import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { motion, transform, type Item, type Pose, type V } from "../core/model";
// Above window sills, below lintels and the walls under a sloped roof.
export const cutHeight = 1;
const above = 4;
// Colors pass through tone mapping, which lifts them.
const ink = new T.MeshBasicMaterial({ color: "#46554e", side: T.DoubleSide }),
  thin = new T.LineBasicMaterial({ color: "#46554e" });
export { ink };
const built = (item: Item) =>
  item.layer === "Architecture" &&
  !item.action &&
  !/^(floor|ceiling|slope)/.test(item.id);
// What hangs above the cut would hide doorways.
export const lintel = (item: Item, mesh: T.Mesh) => {
  if (!built(item)) return false;
  mesh.updateMatrix();
  mesh.geometry.computeBoundingBox();
  const { min } = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix);
  return min.y + item.p[1] >= cutHeight - 0.001;
};
function hull(points: T.Vector2[]) {
  const all = points.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: T.Vector2[]) => {
    const out: T.Vector2[] = [];
    for (const p of list) {
      while (
        out.length > 1 &&
        out[out.length - 1]
          .clone()
          .sub(out[out.length - 2])
          .cross(p.clone().sub(out[out.length - 2])) <= 1e-9
      )
        out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(all), ...half(all.slice().reverse())];
}
// The cut through the walls of an item, in its own frame. Parts are convex.
export function section(item: Item, meshes: T.Mesh[]) {
  if (!built(item)) return;
  const height = cutHeight - item.p[1];
  const faces = meshes.flatMap((mesh, i) => {
    if (
      ["glass", "sky", "mirror", "glow", "fabric"].includes(
        item.parts[i].surface ?? "",
      ) ||
      item.parts[i].shape === "drape"
    )
      return [];
    mesh.updateMatrix();
    const g = mesh.geometry.index
        ? mesh.geometry.toNonIndexed()
        : mesh.geometry,
      at = g.attributes.position;
    const points: T.Vector2[] = [];
    for (let k = 0; k < at.count; k += 3) {
      const corner = [0, 1, 2].map((n) =>
        new T.Vector3()
          .fromBufferAttribute(at, k + n)
          .applyMatrix4(mesh.matrix),
      );
      corner.forEach((a, n) => {
        const b = corner[(n + 1) % 3],
          [p, q] = [a.y - height, b.y - height];
        if (p * q >= 0) return;
        const c = a.clone().lerp(b, p / (p - q));
        points.push(new T.Vector2(c.x, c.z));
      });
    }
    if (points.length < 3) return [];
    const outline = hull(points);
    if (outline.length < 3) return [];
    return [
      new T.ShapeGeometry(new T.Shape(outline))
        .rotateX(Math.PI / 2)
        .translate(0, above - item.p[1], 0),
    ];
  });
  if (!faces.length) return;
  const mesh = new T.Mesh(mergeGeometries(faces), ink);
  mesh.userData.transient = true;
  mesh.visible = false;
  return mesh;
}
// A door in its open position with the path of its edge.
export function swing(item: Item, pose: Pose, bounds: T.Box3) {
  const reach =
    Math.abs(bounds.min.x) > Math.abs(bounds.max.x)
      ? bounds.min.x
      : bounds.max.x;
  if (item.action !== "door" || Math.abs(reach) < 0.45 || bounds.max.y < 1.5)
    return;
  const at = (t: number, x: number, z = 0) => {
    const { p, yaw } = motion(item, t),
      world = transform({ p: transform(pose, p), yaw: pose.yaw + yaw }, [
        x,
        0,
        z,
      ] as V);
    return new T.Vector3(world[0], above, world[2]);
  };
  const points = (item.swing === "both" ? [1, -1] : [1]).flatMap((way) => {
    const arc = Array.from({ length: 25 }, (_, i) =>
      at((way * (24 - i)) / 24, reach),
    );
    const path = [at(0, 0), ...arc];
    return path.slice(1).flatMap((p, i) => [path[i], p]);
  });
  // Points the leaf passes, and half a metre to walk on both sides.
  const spread = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.95].map((f) => f * reach);
  const way = [
    ...(item.swing === "both" ? [1, -1] : [1]).flatMap((s) =>
      Array.from({ length: 14 }, (_, i) => (i + 2) / 15).flatMap((t) =>
        spread.map((x) => at(s * t, x)),
      ),
    ),
    ...[-0.5, -0.35, -0.2, 0.2, 0.35, 0.5].flatMap((z) =>
      spread.map((x) => at(0, x, z)),
    ),
  ];
  const lines = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(points),
    thin,
  );
  lines.userData.transient = true;
  lines.visible = false;
  return { lines, way };
}
