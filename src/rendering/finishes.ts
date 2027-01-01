import * as T from "three";
import type { Part } from "../core/model";
import { surfaceMaps, type Grain } from "./textures";
import { grainOf } from "./geometry";
import { compact } from "./view";
function picture(kind: "sky" | "rug") {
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
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
// Roughness and bump depth per textured surface.
const textured: Record<Grain, [roughness: number, bump: number]> = {
  stone: [0.55, 0.5],
  wood: [0.66, 0.3],
  plaster: [0.92, 0.35],
  fabric: [1, 1.4],
  roof: [0.85, 4],
};
// Software renderers skip relief, which costs the most per pixel.
export function finishes(relief: boolean, veneer?: T.Texture) {
  const maps = new Map<Grain, ReturnType<typeof surfaceMaps>>();
  const pictures = new Map<string, T.CanvasTexture>();
  const cache = new Map<string, T.MeshStandardMaterial>();
  const image = (kind: "sky" | "rug") => {
    if (!pictures.has(kind)) pictures.set(kind, picture(kind));
    return pictures.get(kind)!;
  };
  function create(b: Part, color: string): T.MeshStandardMaterialParameters {
    if (b.surface === "veneer" && veneer)
      return {
        color,
        map: veneer,
        roughness: 0.52,
        ...(relief && { bumpMap: veneer, bumpScale: 0.08 }),
      };
    const grain = grainOf(b);
    if (grain) {
      if (!maps.has(grain))
        maps.set(
          grain,
          surfaceMaps(
            grain,
            // Only long grain and veins need the larger size.
            relief && !compact && (grain === "wood" || grain === "stone")
              ? 1024
              : 512,
            // Expensive without a GPU.
            relief ? 8 : 1,
          ),
        );
      const { map, bump } = maps.get(grain)!;
      const [roughness, bumpScale] = textured[grain];
      return {
        color,
        map,
        ...(relief && { bumpMap: bump, bumpScale }),
        roughness,
        side: grain === "fabric" ? T.DoubleSide : T.FrontSide,
      };
    }
    switch (b.surface) {
      case "sky":
        return {
          map: image("sky"),
          emissive: "white",
          emissiveMap: image("sky"),
          emissiveIntensity: 1.55,
          roughness: 0.94,
        };
      case "rug":
        return { map: image("rug"), color, roughness: 1 };
      case "glass":
        // A dark tint keeps lit panes from hazing over what is behind them.
        return {
          color: new T.Color(color).multiplyScalar(0.25),
          transparent: true,
          opacity: 0.09,
          depthWrite: false,
          roughness: 0.03,
          side: T.DoubleSide,
        };
      case "metal":
        return { color, metalness: 0.9, roughness: 0.27, envMapIntensity: 1.6 };
      case "mirror":
        return { color, metalness: 1, roughness: 0.04 };
      case "ceramic":
        return { color, roughness: 0.16, envMapIntensity: 1.1 };
      case "glow":
        return { color, emissive: color, emissiveIntensity: 1.5 };
      default:
        return { color, roughness: 0.6 };
    }
  }
  return (b: Part, color: string) => {
    const key = (b.surface ?? "") + color;
    if (!cache.has(key))
      cache.set(
        key,
        new T.MeshStandardMaterial({
          // Near faces cast, so light cannot slip behind trim on a wall.
          shadowSide: T.FrontSide,
          ...create(b, color),
        }),
      );
    return cache.get(key)!;
  };
}
