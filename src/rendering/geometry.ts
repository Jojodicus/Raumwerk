import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Part, V } from "../core/model.ts";
import { scale, type Grain } from "./textures.ts";
export const grainOf = (b: Part): Grain | undefined =>
  b.surface === "veneer"
    ? "wood"
    : b.surface === "stone" ||
        b.surface === "wood" ||
        b.surface === "plaster" ||
        b.surface === "fabric" ||
        b.surface === "roof"
      ? b.surface
      : undefined;
// Box projection in metres. Wood grain follows the longest edge.
function project(source: T.BufferGeometry, b: Part, grain: Grain) {
  const g = source.index ? source.toNonIndexed() : source;
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = new Float32Array(p.count * 2),
    [su, sv] = scale[grain];
  const long = b.size.indexOf(Math.max(...b.size));
  // Shift separate boards and tiles. Painted walls continue across parts.
  const seed =
    grain === "wood" || grain === "stone"
      ? Math.abs(
          Math.sin(
            b.offset[0] * 91.7 + b.offset[1] * 37.3 + b.offset[2] * 53.1,
          ),
        )
      : 0;
  for (let i = 0; i < p.count; i += 3) {
    const normal = [0, 1, 2].map((k) =>
      Math.abs(
        n.getComponent(i, k) +
          n.getComponent(i + 1, k) +
          n.getComponent(i + 2, k),
      ),
    );
    const face = normal.indexOf(Math.max(...normal));
    let [u, v] = face === 1 ? [0, 2] : face === 0 ? [2, 1] : [0, 1];
    if (grain === "wood" && u === long) [u, v] = [v, u];
    for (let j = i; j < i + 3; j++) {
      uv[j * 2] = (p.getComponent(j, u) + b.offset[u]) / su + seed;
      uv[j * 2 + 1] = (p.getComponent(j, v) + b.offset[v]) / sv + seed * 7;
    }
  }
  g.setAttribute("uv", new T.BufferAttribute(uv, 2));
  return g;
}
function wrap(
  g: T.BufferGeometry,
  around: number,
  along: number,
  grain: Grain,
) {
  const uv = g.attributes.uv,
    [su, sv] = scale[grain];
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (uv.getX(i) * around) / su, (uv.getY(i) * along) / sv);
  return g;
}
// The face a mirror reflects from, on the positive side of its thinnest axis.
// Cut to the glass, since a rectangle would show the room beyond its edge.
// Outlines and discs face along their depth. A reflector looks along local Z.
export function mirrorFace(b: Part) {
  const [x, y, z] = b.size,
    cut = b.shape === "prism" || b.shape === "slab" ? b.outline : undefined;
  const axis = cut
    ? b.shape === "slab"
      ? 1
      : 2
    : b.round || y < Math.min(x, z)
      ? 1
      : x < z
        ? 0
        : 2;
  const width = axis === 0 ? z : x,
    height = axis === 1 ? z : y;
  // Turning the face up points shape Y along negative Z.
  const surface = cut
    ? new T.ShapeGeometry(
        new T.Shape(cut.map(([u, v]) => new T.Vector2(u, axis === 1 ? -v : v))),
      )
    : b.round
      ? new T.CircleGeometry(0.5 / Math.max(1, b.taper ?? 1), 56).scale(
          width,
          height,
          1,
        )
      : new T.PlaneGeometry(width, height);
  const offset: V = [0, 0, 0],
    turn: V = [0, 0, 0];
  offset[axis] = b.size[axis] / 2 + 0.0008;
  if (axis === 0) turn[1] = Math.PI / 2;
  if (axis === 1) turn[0] = -Math.PI / 2;
  return { surface, width, height, offset, turn };
}
export function geometry(b: Part, layer?: string): T.BufferGeometry {
  const [x, y, z] = b.size,
    grain = grainOf(b),
    least = Math.min(...b.size);
  if (b.shape === "tube" && b.path)
    return new T.TubeGeometry(
      new T.CatmullRomCurve3(b.path.map((p: V) => new T.Vector3(...p))),
      72,
      least / 2,
      12,
    );
  if (b.shape === "leaf") {
    // A pointed blade along Y. The two smaller sizes set width and thickness.
    const g = new T.SphereGeometry(0.5, 14, 18),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const t = Math.min(1, Math.max(0, a.getY(i) + 0.5));
      const ring = Math.max(0.02, 2 * Math.sqrt(t * (1 - t)));
      const blade = (1.75 * Math.sqrt(t) * (1 - t) ** 0.75) / ring;
      a.setX(i, a.getX(i) * blade);
      a.setZ(i, a.getZ(i) * blade);
    }
    g.scale(x, y, z);
    g.computeVertexNormals();
    return g;
  }
  if (b.shape === "pot")
    return new T.CylinderGeometry(0.5, 0.36, 1, 48).scale(x, y, z);
  if (b.outline && (b.shape === "prism" || b.shape === "slab")) {
    const flat = b.shape === "slab",
      depth = flat ? y : z;
    const g = new T.ExtrudeGeometry(
      new T.Shape(b.outline.map(([u, v]) => new T.Vector2(u, v))),
      { depth, bevelEnabled: false },
    ).translate(0, 0, -depth / 2);
    // Shape Y becomes local Z.
    if (flat) g.rotateX(Math.PI / 2);
    return grain ? project(g, b, grain) : g;
  }
  if (b.shape === "drape") {
    const g = new T.PlaneGeometry(x, y, 72, 16),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const px = a.getX(i),
        fall = 0.5 - a.getY(i) / y;
      const wave =
        Math.sin(px * 105 + fall * 0.7) * 0.36 + Math.sin(px * 47) * 0.14;
      a.setZ(i, wave * z * (0.55 + 0.45 * fall));
      a.setX(i, px * (1 - (a.getY(i) / Math.max(1, y)) * 0.12));
    }
    g.computeVertexNormals();
    return grain ? wrap(g, x, y, grain) : g;
  }
  if (b.round) {
    const taper = b.taper ?? 1,
      top = taper > 1 ? 0.5 / taper : 0.5,
      bottom = taper > 1 ? 0.5 : 0.5 * taper;
    const g = new T.CylinderGeometry(top, bottom, 1, 56).scale(x, y, z);
    return grain ? wrap(g, Math.PI * x, y, grain) : g;
  }
  if (b.shape === "pillow") {
    // Inflate a subdivided cover with a softer crown and tucked corners.
    const g = new T.BoxGeometry(2, 2, 2, 26, 24, 12),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getY(i),
        w = p.getZ(i);
      const k = 0.5 / (u ** 6 + v ** 6 + w ** 4) ** (1 / 6);
      const pinch =
        1 - 0.12 * (u * v) ** 2 - 0.03 * Math.cos(u * 19 + v) * v ** 6;
      p.setXYZ(i, x * u * k, y * v * k, z * w * k * pinch);
    }
    g.computeVertexNormals();
    return grain ? project(g, b, grain) : g;
  }
  const radius = b.radius ?? (layer === "Furniture" ? 0.004 : 0);
  const r = Math.min(radius, least * 0.49);
  const g =
    r > 0.0005
      ? new RoundedBoxGeometry(x, y, z, r > 0.02 ? 6 : 1, r)
      : new T.BoxGeometry(x, y, z);
  return grain ? project(g, b, grain) : g;
}

// Keep polygonal outlines and continue the boards across adjoining floor parts.
export function projectBoards(g: T.BufferGeometry, offset: V, yaw = 0) {
  const { position, uv } = g.attributes;
  // Use the assembled home as the origin so even a turned threshold meets both rooms.
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    uv.setXY(i, x * c + z * s + offset[0], z * c - x * s + offset[2]);
  }
}
