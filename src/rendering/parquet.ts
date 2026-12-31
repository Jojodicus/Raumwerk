import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  MeshStandardMaterial,
} from "three";
export function parquet(w: number, d: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  let seed = 23;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  ctx.fillStyle = "#885c3a";
  ctx.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col < 2; col++) {
      const x = 512 * col + (row % 3) * 170,
        y = row * 64;
      ctx.fillStyle = "hsl(31 42% " + (58 + random() * 11) + "%)";
      ctx.fillRect(x, y, 511, 63);
      for (let j = 0; j < 90; j++) {
        ctx.fillStyle = random() > 0.5 ? "#5629100d" : "#fff4d818";
        ctx.fillRect(x + random() * 320, y + random() * 63, random() * 190, 1);
      }
    }
  }
  const map = new CanvasTexture(canvas);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  map.repeat.set(w / 3.2, d / 3.2);
  map.anisotropy = 4;
  return new MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.6,
    roughness: 0.48,
  });
}
