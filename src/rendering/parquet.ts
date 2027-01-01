import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  MeshStandardMaterial,
} from "three";
import boards from "./maps/wooden_floor_01.jpg";
import veneer from "./maps/oak_veneer_01.jpg";

// Retain scanned fibres, knots and joints but set the finish independently.
export async function oakMap(kind: "boards" | "veneer") {
  const img = new Image();
  img.src = kind === "boards" ? boards : veneer;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = pixels.data;
  const base = kind === "boards" ? [171, 143, 109] : [222, 217, 211];
  let total = 0;
  for (let i = 1; i < d.length; i += 4) total += d[i];
  const mean = total / (d.length / 4);
  for (let i = 0; i < d.length; i += 4) {
    const value = (d[i + 1] - mean) * (kind === "boards" ? 0.64 : 1.32);
    for (let k = 0; k < 3; k++) d[i + k] = base[k] + value;
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new CanvasTexture(canvas);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  if (kind === "boards") map.repeat.set(1 / 3.6, 1 / 3.6);
  return map;
}
export function parquet(map: CanvasTexture) {
  return new MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.12,
    roughness: 0.5,
  });
}
