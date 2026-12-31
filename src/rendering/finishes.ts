import * as T from "three";
import type { Part } from "../core/model";
type Surface = "fabric" | "wood" | "sky" | "rug";
const glass = (color: string) =>
  new T.MeshStandardMaterial({
    color,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    roughness: 0.08,
  });
function texture(kind: Surface) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  let seed = 47;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === "sky") {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#9cc8e7");
    sky.addColorStop(0.58, "#fffae9");
    sky.addColorStop(1, "#789369");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 512);
    ctx.filter = "blur(8px)";
    for (let j = 0; j < 320; j++) {
      const x = random() * 512,
        y = 240 + random() * 290 + 80 * Math.sin(x / 90);
      ctx.fillStyle = ["#56745788", "#b4c581aa", "#d1dca3aa", "#51756399"][
        j % 4
      ];
      ctx.beginPath();
      ctx.arc(x, y, 6 + random() * 30, 0, 2 * Math.PI);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = "#eeeeee";
    ctx.fillRect(0, 0, 512, 512);
    if (kind === "wood") {
      for (let i = 0; i < 2200; i++) {
        const x = random() * 512;
        ctx.strokeStyle = random() > 0.5 ? "#4a2d1612" : "#fff9e355";
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 10, 156, x - 8, 312, x, 512);
        ctx.stroke();
      }
    } else {
      const data = ctx.getImageData(0, 0, 512, 512);
      for (let i = 0; i < data.data.length; i += 4) {
        const l =
          230 +
          random() * 25 -
          (i % 16 < 8 ? 13 : 0) -
          (Math.floor(i / 2048) % 4 < 2 ? 9 : 0);
        data.data[i] = data.data[i + 1] = data.data[i + 2] = l;
      }
      ctx.putImageData(data, 0, 0);
      if (kind === "rug") {
        ctx.strokeStyle = "#746453";
        ctx.lineWidth = 2;
        for (const pad of [11, 16, 24])
          ctx.strokeRect(pad, pad, 512 - 2 * pad, 512 - 2 * pad);
        ctx.lineWidth = 1;
        ctx.strokeStyle = "#93857588";
        for (let x = 28; x < 485; x += 38)
          for (let y = 28; y < 485; y += 38) {
            ctx.beginPath();
            ctx.moveTo(x, y + 18);
            ctx.lineTo(x + 18, y);
            ctx.lineTo(x + 36, y + 18);
            ctx.lineTo(x + 18, y + 36);
            ctx.closePath();
            ctx.stroke();
          }
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function finishes() {
  const maps = new Map<Surface, T.CanvasTexture>();
  const cache = new Map<string, T.MeshStandardMaterial>();
  return (b: Part, color: string) => {
    const kind = b.surface!;
    const key = kind + color;
    if (kind === "glass") {
      if (!cache.has(key)) cache.set(key, glass(color));
      return cache.get(key)!;
    }
    if (!maps.has(kind)) maps.set(kind, texture(kind));
    if (!cache.has(key)) {
      const map = maps.get(kind)!;
      cache.set(
        key,
        new T.MeshStandardMaterial({
          map,
          color: kind === "sky" ? "white" : color,
          roughness: kind === "wood" ? 0.52 : 0.94,
          ...(kind === "sky"
            ? { emissive: "white", emissiveMap: map, emissiveIntensity: 1.55 }
            : {}),
        }),
      );
    }
    return cache.get(key)!;
  };
}
