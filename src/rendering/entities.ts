import { finishes } from "./finishes";
import { parquet } from "./parquet";
import * as T from "three";
import { apartment } from "../rooms/assembly";
import { motion, transform } from "../core/model";
import { effective, powered, type State } from "../persistence/state";
import type { physics } from "../physics/world";
import type { view } from "./view";
export function entities(
  v: ReturnType<typeof view>,
  sim: Awaited<ReturnType<typeof physics>>,
) {
  const finish = finishes();
  return apartment.flatMap(({ room, pose }) => {
    const prefix = room.id + "/";
    return room.items.map((item) => {
      const id = prefix + item.id,
        g = new T.Group();
      g.name = id;
      v.model.add(g);
      const parts = item.parts.map((b) => {
        const mesh = v.mesh(b, ["sofa", "bed"].includes(item.id));
        mesh.rotation.z = b.tilt ?? 0;
        if (item.id === "floor" && b.surface === "wood")
          mesh.material = parquet(b.size[0], b.size[2]);
        mesh.name = id;
        g.add(mesh);
        return {
          mesh,
          b,
          sync: b.solid ? sim.add(b, !!item.action, room.id) : null,
        };
      });
      const light = item.light
        ? new T.PointLight("#ffdfae", item.light, 6)
        : null;
      if (light) g.add(light);
      let progress = 0;
      let previous: State | undefined;
      function sync(s: State, dt: number) {
        if (previous === s && (progress === 0 || progress === 1)) return;
        previous = s;
        const variant = s.variants[s.active],
          i = effective(item, id, s);
        const on = variant.actions[id] ?? item.action === "switch";
        progress = T.MathUtils.clamp(
          Number(on),
          progress - dt * 1.35,
          progress + dt * 1.35,
        );
        const local = motion(i, progress * progress * (3 - 2 * progress));
        const world = {
          p: transform(pose, local.p),
          yaw: pose.yaw + local.yaw,
        };
        g.position.set(...world.p);
        g.rotation.y = world.yaw;
        if (light)
          light.intensity = powered(
            room.links,
            item.id,
            variant.actions,
            prefix,
          )
            ? item.light!
            : 0;
        for (const { mesh, b, sync } of parts) {
          if (b.surface)
            mesh.material = finish(b, variant.edits[id]?.color ?? b.color);
          else if (item.id !== "floor")
            mesh.material = v.material(
              (item.action === "switch" && on && b === item.parts[1]
                ? "#83d5aa"
                : variant.edits[id]?.color) ?? b.color,
            );
          sync?.(world, true);
        }
      }
      return { g, item, id, room, sync, light };
    });
  });
}
export type Entity = ReturnType<typeof entities>[number];
