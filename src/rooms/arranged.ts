import { furniture } from "../components/catalog.ts";
import {
  attachedPose,
  canEdit,
  duplicate,
  type Item,
  type Pose,
  type Room,
  type V,
} from "../core/model.ts";
import type { State } from "../persistence/state.ts";
type Placed = { room: Room; pose: Pose };
type Variant = State["variants"][number];
const stretch = (i: Item, scale?: V): Item =>
  scale
    ? {
        ...i,
        parts: i.parts.map((b) => ({
          ...b,
          size: b.size.map((n, k) => n * scale[k]) as V,
          offset: b.offset.map((n, k) => n * scale[k]) as V,
        })),
      }
    : i;
// The home as a layout furnishes it, for checks outside the app.
export const arranged = (home: Placed[], layout: Variant): Placed[] =>
  home.map(({ room, pose }) => {
    const id = (i: Item) => room.id + "/" + i.id,
      gone = new Set(layout.removed),
      owner = (i: Item) =>
        room.items.find((o) => o.id === (i.parent ?? i.extension?.table));
    const own = room.items.flatMap((i) => {
      const base = owner(i),
        whole = base ?? i,
        edit = canEdit(whole) ? layout.edits[id(whole)] : undefined;
      if (gone.has(id(whole))) return [];
      if (!edit) return [i];
      const next = base
        ? attachedPose(i, base, edit, edit.scale)
        : { p: edit.p, yaw: edit.yaw };
      return [stretch({ ...i, ...next }, edit.scale)];
    });
    const added = (layout.additions ?? []).flatMap((a) => {
      const [at, name] = a.id.split("/");
      if (at !== room.id) return [];
      const [from, of] = a.of?.split("/") ?? [],
        origin = home.find((h) => h.room.id === from)?.room,
        source = origin?.items.find((i) => i.id === of);
      const item = a.kind
        ? furniture(a.kind, name, a.p)
        : source && duplicate(origin!, source, name, a.p);
      if (!item) return [];
      const edit = layout.edits[a.id];
      return [
        stretch(
          { ...item, ...(edit && { p: edit.p, yaw: edit.yaw }) },
          edit?.scale,
        ),
      ];
    });
    return { pose, room: { ...room, items: [...own, ...added] } };
  });
