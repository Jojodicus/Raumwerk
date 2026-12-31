import { initial, type Note, type State } from "./state.ts";
// Joins two states that grew from the same base, piece by piece. Whoever
// changed something keeps it. If both changed the same piece, the own change
// counts. Two texts for one note are both kept.
type Variant = State["variants"][number];
type Table<T> = Record<string, T>;
// Files do not keep the order of keys.
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const [x, y] = [a, b] as Table<unknown>[];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) =>
    same(x[k], y[k]),
  );
}
function three<T>(
  base: Table<T>,
  mine: Table<T>,
  theirs: Table<T>,
  join: (b: T | undefined, m: T, t: T) => T = (_, m) => m,
) {
  const out: Table<T> = {};
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const [b, m, t] = [base[key], mine[key], theirs[key]];
    const next = same(m, b)
      ? t
      : same(t, b) || same(m, t)
        ? m
        : m === undefined || t === undefined
          ? // Changed beats deleted.
            (m ?? t)
          : join(b, m, t);
    if (next !== undefined) out[key] = next;
  }
  return out;
}
const set = (list: string[] = []) =>
  Object.fromEntries(list.map((k) => [k, k]));
const table = <T extends { id: string }>(list: T[] = []) =>
  Object.fromEntries(list.map((n) => [n.id, n]));
function notes(b: Note | undefined, m: Note, t: Note): Note {
  const { text, photos, ...rest } = three<unknown>(b ?? {}, m, t) as Note;
  return {
    ...rest,
    text:
      m.text !== t.text && m.text !== b?.text && t.text !== b?.text
        ? [t.text, m.text].filter((s) => s.trim()).join("\n\n")
        : text,
    photos:
      photos &&
      Object.keys(three(set(b?.photos), set(m.photos), set(t.photos))),
  };
}
function layout(b: Variant | undefined, m: Variant, t: Variant): Variant {
  const removed = Object.keys(
      three(set(b?.removed), set(m.removed), set(t.removed)),
    ),
    additions = Object.values(
      three(table(b?.additions), table(m.additions), table(t.additions)),
    );
  return {
    id: m.id,
    name: m.name === b?.name ? t.name : m.name,
    ...((m.by ?? t.by) && { by: m.by ?? t.by }),
    actions: three(b?.actions ?? {}, m.actions, t.actions),
    edits: three(b?.edits ?? {}, m.edits, t.edits),
    ...(removed.length && { removed }),
    ...(additions.length && { additions }),
  };
}
export function merge(
  base: State | undefined,
  mine: State,
  theirs: State,
): State {
  // Without a common past, layouts from older files that differ share only
  // their name. Both stay.
  const chosenId = mine.variants[mine.active].id,
    apart = new Map<string, string>();
  const own = mine.variants.flatMap((v) => {
    const other = theirs.variants.find((t) => t.id === v.id);
    if (base || !other || same({ ...v, actions: 0 }, { ...other, actions: 0 }))
      return [v];
    if (!Object.keys(v.edits).length && !v.removed && !v.additions) return [];
    const id = v.id + "+";
    apart.set(v.id, id);
    return [{ ...v, id }];
  });
  const { original, ...others } = three(
    table(base?.variants),
    table(own),
    table(theirs.variants),
    layout,
  );
  const list = three(
    table(base?.notes),
    table(mine.notes),
    table(theirs.notes),
    notes,
  );
  // Notes keep their numbers.
  const order = [...theirs.notes, ...mine.notes],
    all = [...new Set(order.map((n) => n.id))].flatMap((id) => list[id] ?? []);
  const variants = [original, ...Object.values(others)];
  // Two devices may choose the same name.
  const names = new Set<string>();
  for (const [i, v] of variants.entries()) {
    let { name } = v;
    for (let n = 2; names.has(name); n++) name = `${v.name.slice(0, 44)} ${n}`;
    names.add(name);
    if (name !== v.name) variants[i] = { ...v, name };
  }
  // Everyone looks at the layout they chose. A new device starts where the
  // last one was.
  const blank = !base && same(mine, initial()),
    id = blank
      ? theirs.variants[theirs.active].id
      : (apart.get(chosenId) ?? chosenId),
    active = variants.findIndex((v) => v.id === id);
  return { version: 2, active: Math.max(0, active), notes: all, variants };
}
