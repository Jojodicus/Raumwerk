import type { Note, State } from "./state.ts";
// Joins two states that grew from the same base, piece by piece. Whoever
// changed something keeps it. Nothing that both changed is lost silently.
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
  // The first layout is the original, whatever its name.
  const layouts = (s?: State) =>
    Object.fromEntries(
      (s?.variants ?? []).map((v, i) => [i ? "=" + v.name : "original", v]),
    );
  const [b, m, t] = [layouts(base), layouts(mine), layouts(theirs)];
  // Without a common past, equal names do not mean the same layout.
  if (!base)
    for (const key of Object.keys(m)) {
      const [own, other] = [m[key], t[key]];
      if (!other || same({ ...own, actions: 0 }, { ...other, actions: 0 }))
        continue;
      delete m[key];
      if (!Object.keys(own.edits).length && !own.removed && !own.additions)
        continue;
      let name = own.name;
      for (let n = 2; t["=" + name] || m["=" + name]; n++)
        name = `${own.name.slice(0, 44)} ${n}`;
      m["=" + name] = { ...own, name };
    }
  const { original, ...others } = three(b, m, t, layout);
  const own = mine.variants[mine.active].name;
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
  // Everyone looks at the layout they chose.
  const active = mine.active
    ? variants.findIndex((v, i) => i && v.name === own)
    : 0;
  return { version: 2, active: Math.max(0, active), notes: all, variants };
}
