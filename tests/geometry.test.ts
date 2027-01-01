import { expect, test } from "vitest";
import { box, prism } from "../src/components/kit.ts";
import { mirrorFace } from "../src/rendering/geometry.ts";

test("the reflection follows the glass outline and preserves edge-on rectangular mirrors", () => {
  const glass = prism(
    [
      [-0.4, -1],
      [0.4, -1],
      [0.4, 0.6],
      [0, 1],
      [-0.4, 0.6],
    ],
    0.01,
  );
  const surface = mirrorFace(glass);
  const points = surface.attributes.position;
  expect(points.count).toBe(5);
  for (let i = 0; i < points.count; i++)
    expect(Math.abs(points.getX(i)) + points.getY(i)).toBeLessThanOrEqual(
      1.00001,
    );
  for (const size of [
    [0.8, 2, 0.01],
    [0.01, 2, 0.8],
  ] as const) {
    const rect = mirrorFace(box([...size], "#ffffff"));
    rect.computeBoundingBox();
    expect(rect.boundingBox!.max.x).toBeCloseTo(0.4);
    expect(rect.boundingBox!.max.y).toBe(1);
  }
});
