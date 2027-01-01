import * as T from "three";
import { expect, test } from "vitest";
import { box, prism, slab } from "../src/components/kit.ts";
import type { Part } from "../src/core/model.ts";
import { mirrorFace } from "../src/rendering/geometry.ts";
// Corners and facing of the reflection, relative to the part.
function reflected(b: Part) {
  const { surface, offset, turn } = mirrorFace(b);
  const placed = new T.Mesh(surface);
  placed.position.set(...offset);
  placed.rotation.set(...turn);
  placed.updateMatrixWorld();
  const { position, normal, index } = {
    ...surface.attributes,
    index: surface.index!,
  } as {
    position: T.BufferAttribute;
    normal: T.BufferAttribute;
    index: T.BufferAttribute;
  };
  const points = Array.from({ length: position.count }, (_, i) =>
    new T.Vector3()
      .fromBufferAttribute(position, i)
      .applyMatrix4(placed.matrixWorld),
  );
  const [p, q, r] = [0, 1, 2].map((i) => points[index.getX(i)]);
  return {
    points,
    bounds: new T.Box3().setFromPoints(points),
    // Shading and the visible side must agree.
    facing: new T.Vector3()
      .fromBufferAttribute(normal, 0)
      .transformDirection(placed.matrixWorld),
    front: q.clone().sub(p).cross(r.clone().sub(p)).normalize(),
  };
}
const near = (v: T.Vector3, to: [number, number, number]) =>
  v.toArray().forEach((n, i) => expect(n).toBeCloseTo(to[i], 5));
// Uneven on both axes, so a flipped or turned outline shows.
const outline: [number, number][] = [
  [-0.4, -1],
  [0.4, -1],
  [0.4, 0.6],
  [0.1, 1],
  [-0.4, 0.6],
];
test("the reflection follows the outline of a prism and a slab", () => {
  for (const [part, axis, facing] of [
    [prism(outline, 0.01), 1, [0, 0, 1]],
    [slab(outline, 0.01), 2, [0, 1, 0]],
    // The outline stays the face of a deep block.
    [prism(outline, 3), 1, [0, 0, 1]],
    [slab(outline, 3), 2, [0, 1, 0]],
  ] as const) {
    const face = reflected(part);
    near(face.facing, [...facing]);
    near(face.front, [...facing]);
    const corners = face.points.map((p) => [p.x, p.getComponent(axis)]);
    expect(corners).toHaveLength(5);
    for (const [u, v] of part.outline!)
      expect(corners.some(([a, b]) => Math.hypot(a - u, b - v) < 1e-5)).toBe(
        true,
      );
  }
});
test("a round mirror reflects across its disc, not along its rim", () => {
  const disc: Part = { ...box([0.8, 0.02, 0.6], "#ffffff"), round: true };
  for (const [taper, radius] of [
    [undefined, 0.5],
    [0.5, 0.5],
    [2, 0.25],
  ] as const) {
    const face = reflected({ ...disc, taper });
    near(face.facing, [0, 1, 0]);
    near(face.front, [0, 1, 0]);
    near(face.bounds.max, [0.8 * radius, 0.0108, 0.6 * radius]);
    for (const p of face.points)
      expect(Math.hypot(p.x / 0.8, p.z / 0.6)).toBeLessThanOrEqual(
        radius + 1e-5,
      );
  }
});
test("a rectangular mirror reflects from its thinnest axis", () => {
  for (const [size, facing] of [
    [
      [0.01, 2, 0.8],
      [1, 0, 0],
    ],
    [
      [0.8, 0.01, 2],
      [0, 1, 0],
    ],
    [
      [0.8, 2, 0.01],
      [0, 0, 1],
    ],
  ] as const) {
    const face = reflected(box([...size], "#ffffff"));
    near(face.facing, [...facing]);
    near(face.front, [...facing]);
    size.forEach((s, i) =>
      expect(face.bounds.max.getComponent(i)).toBeCloseTo(
        s / 2 + (facing[i] ? 0.0008 : 0),
      ),
    );
  }
});
