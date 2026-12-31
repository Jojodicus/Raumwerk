import * as T from "three";
import type { Room } from "../core/model";
import { away, floors } from "../rooms/assembly";
import type { Entity } from "./entities";
type Source = { object: T.Object3D; room: Room };
type Caster = T.PointLight | T.SpotLight;
type Distance = (room: Room) => number;
// Every shadow and every grid of bounced light occupies a texture unit. A
// constant number stays on, because a change compiles all materials again.
// Shadows are kept until something close to their room moves.
export function lights(
  renderer: T.WebGLRenderer,
  list: Entity[],
  sun: T.DirectionalLight,
) {
  const roomy = renderer.capabilities.maxTextures >= 32;
  const all = list.flatMap(({ lights, room }) =>
    lights.children
      .filter((c) => c instanceof T.PointLight || c instanceof T.SpotLight)
      .map((object) => ({ object: object as Caster, room })),
  );
  const shadows = [sun, ...all.map((l) => l.object)].map((l) => l.shadow!);
  for (const s of shadows) {
    s.autoUpdate = false;
    s.needsUpdate = true;
  }
  const groups: { sources: Source[]; limit: number }[] = [];
  function add(sources: Source[], limit = roomy ? 8 : 2) {
    if (sources.length > limit) groups.push({ sources, limit });
  }
  for (const kind of [T.PointLight, T.SpotLight])
    add(
      all.filter((l) => l.object instanceof kind),
      roomy ? 8 : renderer.shadowMap.enabled ? 2 : 4,
    );
  let latest: Distance = () => 0;
  function apply(distance: Distance) {
    let changed = false;
    for (const { sources, limit } of groups) {
      const chosen = sources
        .map((s) => ({ ...s, d: distance(s.room) }))
        .sort((a, b) => a.d - b.d || a.object.id - b.object.id)
        .slice(0, limit)
        .map((s) => s.object);
      for (const { object } of sources) {
        const on = chosen.includes(object);
        changed ||= object.visible !== on;
        object.visible = on;
      }
    }
    if (changed) renderer.shadowMap.needsUpdate = true;
    return changed;
  }
  return {
    add,
    // Keeps the closest rooms lit. Returns whether the selection changed.
    choose(distance: Distance) {
      latest = distance;
      return apply(distance);
    },
    // Redraws the shadows around a point that something moved from or to.
    stir({ x, z }: { x: number; z: number }) {
      sun.shadow.needsUpdate = true;
      for (const { object, room } of all) {
        const floor = floors.find((f) => f.room === room)!;
        if (away(floor, x, z) < 0.6) object.shadow!.needsUpdate = true;
      }
      renderer.shadowMap.needsUpdate = true;
    },
    // Captures with other rooms lit, then restores the visible selection.
    // Shadows drawn from the plain boxes are discarded.
    during(distance: Distance, closed: boolean, capture: () => void) {
      const stale = shadows.filter((s) => s.needsUpdate || !closed);
      for (const s of stale) s.needsUpdate = true;
      apply(distance);
      capture();
      apply(latest);
      for (const s of stale) s.needsUpdate = true;
      if (stale.length) renderer.shadowMap.needsUpdate = true;
    },
  };
}
export type Lights = ReturnType<typeof lights>;
