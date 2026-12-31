import { finishes } from "./finishes";
import { parquet } from "./parquet";
import * as T from "three";
import { apartment } from "../rooms/assembly";
import { motion, transform, type Item } from "../core/model";
import { effective, powered, type State } from "../persistence/state";
import type { physics } from "../physics/world";
import type { view } from "./view";
function lamp(power: number) {
  const light = new T.PointLight("#fff0dc", power, 9, 1.8);
  light.position.y = -0.03;
  shadow(light);
  return light;
}
function windowLight({ p: [x, y, z], power }: NonNullable<Item["daylight"]>) {
  const light = new T.SpotLight("#eaf3ff", power, 9, 0.8, 0.6, 1.5);
  light.position.set(x, y, z);
  light.target.position.set(x, y - 1.5, z + 2.2);
  shadow(light);
  return light;
}
function shadow(light: T.SpotLight | T.PointLight) {
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -0.0002;
  light.shadow.normalBias = 0.012;
  light.shadow.radius = 4;
  light.shadow.camera.near = 0.05;
}
export function entities(
  v: ReturnType<typeof view>,
  sim: Awaited<ReturnType<typeof physics>>,
) {
  const finish = finishes(v.fast);
  return apartment.flatMap(({ room, pose }) => {
    const prefix = room.id + "/";
    return room.items.map((item) => {
      const id = prefix + item.id,
        g = new T.Group();
      g.name = id;
      v.model.add(g);
      const parts = item.parts.map((b) => {
        const mesh = v.mesh(b, item.layer);
        mesh.material = finish(b, b.color);
        if (item.id === "floor" && b.surface === "wood") {
          // Boards are laid out over the whole face.
          mesh.geometry.dispose();
          mesh.geometry = new T.BoxGeometry(...b.size);
          mesh.material = parquet(b.size[0], b.size[2]);
        }
        mesh.name = id;
        g.add(mesh);
        return {
          mesh,
          b,
          sync: b.solid ? sim.add(b, !!item.action, room.id) : null,
        };
      });
      const light = item.light ? lamp(item.light) : null;
      if (light) {
        light.castShadow = v.fast;
        g.add(light);
      }
      const daylight = item.daylight && windowLight(item.daylight);
      if (daylight) g.add(daylight, daylight.target);
      let progress = 0;
      let previous: State | undefined;
      function sync(s: State, dt: number) {
        if (previous === s && Number.isInteger(progress)) return;
        previous = s;
        const variant = s.variants[s.active],
          i = effective(item, id, s);
        const on = variant.actions[id] ?? item.action === "switch";
        progress = T.MathUtils.clamp(
          on === "back" ? -1 : Number(on),
          progress - dt * 1.35,
          progress + dt * 1.35,
        );
        const amount = Math.abs(progress);
        const local = motion(
          i,
          Math.sign(progress) * amount * amount * (3 - 2 * amount),
        );
        const world = {
          p: transform(pose, local.p),
          yaw: pose.yaw + local.yaw,
        };
        g.position.set(...world.p);
        g.rotation.y = world.yaw;
        const lit = powered(room.links, item.id, variant.actions, prefix);
        if (light) light.intensity = lit ? item.light! : 0;
        for (const { mesh, b, sync } of parts) {
          if (item.id !== "floor" || b.surface !== "wood")
            mesh.material = finish(
              b.surface === "glow" && !lit ? { ...b, surface: "ceramic" } : b,
              variant.edits[id]?.color ?? b.color,
            );
          sync?.(world, true);
        }
      }
      return { g, item, id, room, sync, light: !!item.light };
    });
  });
}
export type Entity = ReturnType<typeof entities>[number];
