import * as T from "three";
// Deterministic tileable height fields. Each repeats over a real size in metres.
export type Grain = "stone" | "wood" | "plaster" | "fabric" | "roof";
export const scale: Record<Grain, [number, number]> = {
  stone: [2.4, 2.4],
  wood: [0.6, 2.4],
  plaster: [1.2, 1.2],
  fabric: [0.32, 0.32],
  roof: [1.2, 1.32],
};
function lattice(seed: number) {
  const values = new Float32Array(65536);
  for (let i = 0; i < values.length; i++) {
    seed = (seed * 16807) % 2147483647;
    values[i] = seed / 2147483647;
  }
  // Smooth value noise over the unit square with integer frequencies.
  return (u: number, v: number, fu: number, fv: number) => {
    const x = (u - Math.floor(u)) * fu,
      y = (v - Math.floor(v)) * fv,
      xi = Math.floor(x),
      yi = Math.floor(y);
    const sx = (x - xi) ** 2 * (3 - 2 * (x - xi)),
      sy = (y - yi) ** 2 * (3 - 2 * (y - yi));
    const at = (a: number, b: number) =>
      values[((a % fu) + (b % fv) * 257 + fu * 31) & 65535];
    const top = at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx,
      bottom = at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx;
    return top * (1 - sy) + bottom * sy;
  };
}
type Texel = [tone: number, height: number];
const paint: Record<
  Grain,
  (n: ReturnType<typeof lattice>, u: number, v: number) => Texel
> = {
  stone(n, u, v) {
    const warp = n(u, v, 5, 5) * 0.16;
    const cloud =
      n(u + warp, v, 4, 4) * 0.42 +
      n(u, v + warp, 11, 9) * 0.27 +
      n(u + warp, v + warp, 27, 23) * 0.18 +
      n(u, v, 90, 90) * 0.08;
    const dust = n(u, v, 256, 256) * 0.05;
    const pore = Math.max(0, n(u, v, 150, 150) - 0.83) * 0.9;
    const t = cloud + dust;
    return [0.7 + t * 0.32 - pore * 0.25, t * 0.55 + dust * 3 - pore];
  },
  wood(n, u, v) {
    const bend = n(u, v, 2, 2) * 0.32 + n(u, v, 5, 4) * 0.08;
    const ring = 0.5 + 0.5 * Math.sin((u * 5 + bend * 4) * Math.PI * 2);
    const band = n(u + bend * 0.12, v, 34, 2);
    const fibre = n(u + bend * 0.05, v, 190, 7),
      fine = n(u, v, 256, 28);
    const pore = Math.max(0, n(u, v, 250, 36) - 0.74) * 1.5;
    const t = ring * 0.14 + band * 0.3 + fibre * 0.32 + fine * 0.24;
    return [0.7 + t * 0.34 - pore * 0.22, t * 0.4 - pore];
  },
  plaster(n, u, v) {
    const soft = n(u, v, 6, 6) * 0.4 + n(u, v, 19, 17) * 0.2;
    const grit = n(u, v, 130, 130) * 0.3 + n(u, v, 256, 256) * 0.2;
    return [0.965 + soft * 0.05, grit + soft * 0.3];
  },
  fabric(n, u, v) {
    const a = Math.sin(u * 64 * Math.PI * 2),
      b = Math.sin(v * 64 * Math.PI * 2);
    const weave = a * b * 0.5 + 0.5;
    const slub = n(u, v, 90, 24) * 0.5 + n(u, v, 24, 90) * 0.5;
    return [
      0.72 + weave * 0.13 + slub * 0.14 + n(u, v, 9, 9) * 0.05,
      weave * 0.7 + slub * 0.5,
    ];
  },
  roof(n, u, v) {
    const column = u * 6,
      row = v * 4,
      across = column - Math.floor(column),
      down = row - Math.floor(row);
    const tile = n(Math.floor(column) / 6, Math.floor(row) / 4, 60, 40);
    const wave = 0.5 - 0.5 * Math.cos(across * Math.PI * 2);
    const lap = Math.min(1, down * 9);
    const moss = Math.max(0, n(u, v, 40, 60) - 0.62) * (1 - lap) * 1.2;
    return [
      0.5 +
        lap * 0.2 +
        wave * 0.12 +
        tile * 0.14 +
        n(u, v, 120, 120) * 0.06 -
        moss,
      wave * 0.7 + (1 - down) * 0.3,
    ];
  },
};
const shade: Record<Grain, (t: number) => number[]> = {
  stone: (t) => [t, t * 0.997, t * 0.985],
  // Dark grain shifts towards brown instead of grey.
  wood: (t) => [t, t ** 1.18, t ** 1.4],
  plaster: (t) => [t, t, t],
  roof: (t) => [t, t, t],
  fabric: (t) => [t, t, t],
};
function canvas(
  size: number,
  anisotropy: number,
  fill: (data: Uint8ClampedArray) => void,
) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!,
    image = ctx.createImageData(size, size);
  fill(image.data);
  ctx.putImageData(image, 0, 0);
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = anisotropy;
  return map;
}
export function surfaceMaps(kind: Grain, size: number, anisotropy: number) {
  const n = lattice(
    { stone: 71, wood: 1913, plaster: 409, fabric: 47, roof: 83 }[kind],
  );
  const texels = new Float32Array(size * size * 2);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [tone, height] = paint[kind](n, x / size, y / size);
      texels[i++] = tone;
      texels[i++] = height;
    }
  const map = canvas(size, anisotropy, (d) => {
    for (let i = 0; i < size * size; i++) {
      const rgb = shade[kind](Math.min(1, texels[i * 2]));
      for (let k = 0; k < 3; k++) d[i * 4 + k] = 255 * rgb[k];
      d[i * 4 + 3] = 255;
    }
  });
  map.colorSpace = T.SRGBColorSpace;
  const bump = canvas(size, anisotropy, (d) => {
    for (let i = 0; i < size * size; i++) {
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 60 + 150 * texels[i * 2 + 1];
      d[i * 4 + 3] = 255;
    }
  });
  return { map, bump };
}
