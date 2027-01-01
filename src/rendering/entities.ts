import { furniture, type Kind } from "../components/catalog";
import { finishes } from "./finishes";
import { projectBoards } from "./geometry";
import { oakMap, parquet } from "./parquet";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { apartment } from "../rooms/assembly";
import {
  attachedPose,
  canEdit,
  duplicate,
  motion,
  transform,
  type Item,
} from "../core/model";
import { effective, powered, type State } from "../persistence/state";
import type { physics } from "../physics/world";
import { lintel, section, swing } from "./plan";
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
// Parts are picked one by one but drawn together, one mesh for each finish.
export const picking = 1;
type Solid = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
function batches(
  parts: { mesh: Solid; b: Item["parts"][number]; lintel: boolean }[],
) {
  const groups = new Map<string, Solid[]>();
  for (const { mesh, b, lintel } of parts) {
    // Panes are sorted by distance, mirrors carry their reflection.
    if (b.surface === "glass" || b.surface === "mirror") continue;
    const key = [mesh.material.uuid, mesh.castShadow, b.surface, lintel].join();
    groups.set(key, [...(groups.get(key) ?? []), mesh]);
  }
  return [...groups.values()]
    .filter((sources) => sources.length > 1)
    .map((sources) => {
      const indexed = sources.every(({ geometry: g }) => g.index);
      const pieces = sources.map((m) => {
        m.updateMatrix();
        m.layers.set(picking);
        const g =
          indexed || !m.geometry.index
            ? m.geometry.clone()
            : m.geometry.toNonIndexed();
        return g.applyMatrix4(m.matrix);
      });
      const mesh: Solid = new T.Mesh(
        mergeGeometries(pieces),
        sources[0].material,
      );
      for (const g of pieces) g.dispose();
      mesh.castShadow = sources[0].castShadow;
      mesh.receiveShadow = true;
      // Exports take the parts.
      mesh.userData.transient = true;
      return { mesh, source: sources[0] };
    });
}
export async function entities(
  v: ReturnType<typeof view>,
  sim: Awaited<ReturnType<typeof physics>>,
) {
  const items = apartment.flatMap(({ room }) => room.items);
  const floor = (i: Item) =>
    i.id === "floor" || /(^|-)threshold(-|$)/.test(i.id);
  const [planks, veneer] = await Promise.all([
    items.some((i) => floor(i) && i.parts.some((p) => p.surface === "wood"))
      ? oakMap("boards")
      : undefined,
    items.some((i) => i.parts.some((p) => p.surface === "veneer"))
      ? oakMap("veneer")
      : undefined,
  ]);
  const finish = finishes(v.fast, veneer);
  const boards = planks && parquet(planks);
  function create(
    { room, pose }: (typeof apartment)[number],
    item: Item,
    added = false,
    origin?: { kind?: Kind; of?: string },
  ) {
    const prefix = room.id + "/";

    const id = prefix + item.id,
      g = new T.Group();
    g.name = id;
    v.model.add(g);
    const link = item.extension;
    const parent = link?.table ?? item.parent;
    const table =
      item.storedFor && room.items.find((t) => t.id === item.storedFor);
    const control = parent ? room.items.find((t) => t.id === parent)! : item;
    const controlId = prefix + control.id;
    // Sliding tops share their table's action. Drawers still open independently.
    const actionId = link ? controlId : id;
    const initiallyOn =
      !!(link ? control : item).initiallyExtended || item.action === "switch";
    const flooring = boards && floor(item);
    const parts = item.parts.map((b) => {
      const mesh = v.mesh(b, item.layer);
      mesh.material = finish(b, b.color);
      if (flooring && b.surface === "wood") {
        projectBoards(
          mesh.geometry,
          transform(pose, transform(item, b.offset)),
          pose.yaw + item.yaw,
        );
        mesh.material = boards!;
      }
      mesh.name = id;
      g.add(mesh);
      return {
        mesh,
        b,
        lintel: lintel(item, mesh),
        sync: b.solid
          ? sim.add(b, !!(item.action || control.action), {
              room: room.id,
              id,
            })
          : null,
      };
    });
    // Lamps stay in the scene when their piece is hidden, only dark. Another
    // number of lamps would compile every material again.
    const lights = new T.Group();
    v.model.add(lights);
    let lit = true;
    const light = item.light ? lamp(item.light) : null;
    if (light) {
      light.castShadow = v.fast;
      lights.add(light);
    }
    const daylight = item.daylight && windowLight(item.daylight);
    if (daylight) lights.add(daylight, daylight.target);
    const drawn = batches(parts);
    for (const { mesh } of drawn) {
      g.add(mesh);
    }
    // Merged meshes look like the parts they stand for.
    function paint() {
      if (light) light.intensity = g.visible && lit ? item.light! : 0;
      if (daylight) daylight.intensity = g.visible ? item.daylight!.power : 0;
      for (const { mesh, source } of drawn) {
        mesh.material = source.material;
        mesh.visible = source.visible;
      }
    }
    // Shown on the plan only.
    const cut = section(
      item,
      parts.map((p) => p.mesh),
    );
    if (cut) g.add(cut);
    let progress = 0;
    let previous: State | undefined;
    function sync(s: State, dt: number) {
      if (previous === s && Number.isInteger(progress)) return;
      previous = s;
      const variant = s.variants[s.active],
        i = effective(item, id, s);
      const removed = !!(
        (table &&
          !variant.removed?.includes(prefix + table.id) &&
          (variant.actions[prefix + table.id] ?? table.initiallyExtended)) ||
        (canEdit(item) && variant.removed?.includes(id)) ||
        (parent && variant.removed?.includes(controlId))
      );
      g.userData.transient = removed;
      const ownerScale = variant.edits[controlId]?.scale;
      const scale =
        item.action === "extend" || item.parent
          ? ownerScale
          : canEdit(item)
            ? variant.edits[id]?.scale
            : undefined;
      g.scale.set(...(scale ?? ([1, 1, 1] as const)));
      const on = variant.actions[actionId] ?? initiallyOn;
      progress = T.MathUtils.clamp(
        on === "back" ? -1 : Number(on),
        progress - dt * 1.35,
        progress + dt * 1.35,
      );
      const amount = Math.abs(progress);
      let local = motion(
        i,
        Math.sign(progress) * amount * amount * (3 - 2 * amount),
      );
      if (parent)
        local = attachedPose(
          local,
          control,
          effective(control, controlId, s),
          ownerScale,
        );
      const enabled = !link?.guest || amount >= 0.85;
      const world = {
        p: transform(pose, local.p),
        yaw: pose.yaw + local.yaw,
      };
      g.position.set(...world.p);
      g.rotation.y = world.yaw;
      lights.position.copy(g.position);
      lights.rotation.copy(g.rotation);
      lit = powered(room.links, item.id, variant.actions, prefix);
      for (const { mesh, b, sync } of parts) {
        if (!flooring || b.surface !== "wood")
          mesh.material = finish(
            b.surface === "glow" && !lit ? { ...b, surface: "ceramic" } : b,
            variant.edits[
              item.action === "extend" || item.parent ? controlId : id
            ]?.color ?? b.color,
          );
        if (link?.guest) {
          mesh.visible = enabled;
          mesh.userData.transient = !enabled;
        }
        sync?.(world, enabled && !removed, scale);
      }
      paint();
    }
    function dispose() {
      g.removeFromParent();
      lights.removeFromParent();
      for (const { mesh, sync } of parts) {
        mesh.geometry.dispose();
        sync?.dispose();
      }
      for (const { mesh } of drawn) mesh.geometry.dispose();
    }
    // Extent before scaling, in the frame of the group.
    const bounds = new T.Box3();
    for (const { mesh } of parts) {
      mesh.updateMatrix();
      mesh.geometry.computeBoundingBox();
      bounds.union(
        mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix),
      );
    }
    const arc = swing(item, pose, bounds);
    if (arc) v.model.add(arc.lines);
    return {
      g,
      item,
      id,
      room,
      parts,
      bounds,
      owner: parent && prefix + parent,
      actionId,
      initiallyOn,
      sync,
      paint,
      mirrors: parts.flatMap(({ mesh, b }) =>
        b.surface === "mirror" ? mesh.children : [],
      ),
      // Walls cut open and the ways of doors, or the whole piece.
      plan(on: boolean) {
        if (cut) cut.visible = on;
        if (arc) arc.lines.visible = on && g.visible;
      },
      // Where a room door swings.
      way: arc?.way,
      lights,
      get lit() {
        return !!light && lit;
      },
      light: !!item.light,
      added,
      origin,
      dispose,
    };
  }
  const list = apartment.flatMap((a) => a.room.items.map((i) => create(a, i)));
  const known = new Map<string, string>();
  function ensure(s: State) {
    const additions = s.variants[s.active].additions ?? [];
    const signatures = new Map(additions.map((a) => [a.id, JSON.stringify(a)]));
    for (let i = list.length - 1; i >= 0 && list[i].added; i--) {
      const e = list[i];
      if (signatures.get(e.id) !== known.get(e.id)) {
        e.dispose();
        list.splice(i, 1);
        known.delete(e.id);
      }
    }
    for (const a of additions) {
      if (known.has(a.id)) continue;
      const [room, id] = a.id.split("/");
      const placed = apartment.find((p) => p.room.id === room);
      if (!placed) continue;
      const [from, name] = a.of?.split("/") ?? [],
        origin = apartment.find((p) => p.room.id === from)?.room,
        source = origin?.items.find((i) => i.id === name);
      const item = a.kind
        ? furniture(a.kind, id, a.p)
        : source && duplicate(origin!, source, id, a.p);
      // The model may have lost the original.
      if (!item) continue;
      list.push(create(placed, item, true, a));
      known.set(a.id, JSON.stringify(a));
    }
    return list;
  }
  return { list, ensure };
}
export type Entity = Awaited<ReturnType<typeof entities>>["list"][number];
