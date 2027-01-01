import { canEdit } from "../core/model.ts";
import { kinds } from "../components/catalog.ts";
import { z } from "zod";
import type { Item } from "../core/model.ts";
const num = z.number().min(-100).max(100);
const point = z.strictObject({
  room: z.string(),
  object: z.string(),
  local: z.tuple([num, num, num]),
  world: z.tuple([num, num, num]),
  snapped: z.boolean(),
});
// The name of a photo, or the picture itself in older files and backups.
export const photo = z
  .string()
  .regex(
    /^([0-9a-f]{32}\.(png|jpeg|webp)|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/,
  );
const note = z.strictObject({
  id: z.string(),
  start: point,
  end: point.optional(),
  text: z.string(),
  photos: z.array(photo),
  modelMeters: z.number().nonnegative().optional(),
  fieldMeters: z.number().positive().optional(),
  // From the assistant, to the text as it was then.
  answer: z.strictObject({ text: z.string(), to: z.string() }).optional(),
});
export type Note = z.infer<typeof note>;
// Older files kept finished notes. Those are settled and leave.
const older = note.extend({ resolved: z.boolean().optional() });
type Older = z.infer<typeof older>;
function unfinished(value: unknown): unknown {
  const s = value as { notes?: Older[] };
  if (!Array.isArray(s.notes)) return value;
  return {
    ...s,
    notes: s.notes
      .filter((n) => n.resolved !== true)
      .map((n) =>
        Object.fromEntries(
          Object.entries(n).filter(([key]) => key !== "resolved"),
        ),
      ),
  };
}
export type Anchor = Note["start"];
// "back" is the second opening direction of a two-way door.
const action = z.union([z.boolean(), z.literal("back")]);
export type Action = z.infer<typeof action>;
const variant = z.strictObject({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(48),
  by: z.literal("assistant").optional(),
  actions: z.record(z.string(), action),
  additions: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[^/]+\/added-[a-f0-9-]+$/),
        // From the catalog, or a copy of a piece in the model.
        kind: z.enum(kinds).optional(),
        of: z.string().optional(),
        p: z.tuple([num, num, num]),
      }),
    )
    .max(500)
    .optional(),
  removed: z.array(z.string()).optional(),
  edits: z.record(
    z.string(),
    z.strictObject({
      p: z.tuple([num, num, num]),
      yaw: num,
      scale: z
        .tuple([
          z.number().positive().max(100),
          z.number().positive().max(100),
          z.number().positive().max(100),
        ])
        .optional(),
      color: z
        .string()
        .regex(/^#[0-9a-f]{6}$/i)
        .optional(),
    }),
  ),
});
const schema = z
  .strictObject({
    version: z.literal(2),
    active: z.int().nonnegative(),
    // Notes belong to the home, whatever layout is shown.
    notes: z.array(note),
    variants: z.array(variant).min(1),
  })
  .refine((s) => !!s.variants[s.active]);
export type State = z.infer<typeof schema>;
// Files of the first version repeated all notes in every layout. Copies that
// say the same are joined, and whatever differs is kept as a note of its own.
const first = z.object({
  version: z.literal(1),
  active: z.int().nonnegative(),
  variants: z.array(z.looseObject({ notes: z.array(older).default([]) })),
});
// Older files knew layouts by name only. Every device derives the same IDs.
function identified(value: unknown): unknown {
  const s = value as { variants?: { id?: string; name?: string }[] };
  if (!Array.isArray(s.variants)) return value;
  return {
    ...s,
    variants: s.variants.map((v, i) => ({
      id: i ? "name:" + v.name : "original",
      ...v,
    })),
  };
}
function upgrade(value: unknown): unknown {
  const old = first.safeParse(value).data;
  if (!old) return identified(value);
  const { active, variants } = old,
    all: Older[] = [],
    origin = new Map<Older, string>();
  const fits = (a: unknown, b: unknown) => !a || !b || a === b;
  for (const { notes } of [variants[active], ...variants].filter((v) => !!v))
    for (const n of notes) {
      const twin = all.find(
        (o) =>
          origin.get(o) === n.id &&
          fits(o.text.trim(), n.text.trim()) &&
          fits(o.fieldMeters, n.fieldMeters),
      );
      if (twin) {
        twin.text ||= n.text;
        twin.photos = [...new Set([...twin.photos, ...n.photos])];
        twin.fieldMeters ??= n.fieldMeters;
        twin.resolved ??= n.resolved;
        continue;
      }
      const taken = all.some((o) => o.id === n.id);
      const kept = { ...n, id: taken ? `${n.id}-${all.length}` : n.id };
      origin.set(kept, n.id);
      all.push(kept);
    }
  return identified({
    version: 2,
    active,
    notes: all,
    variants: variants.map((v) =>
      Object.fromEntries(Object.entries(v).filter(([key]) => key !== "notes")),
    ),
  });
}
export const outdated = (s: string) =>
  (JSON.parse(s) as { version?: number }).version === 1;
// One broken photo must not cost the layouts.
export const parse = (s: string) =>
  schema.parse(
    unfinished(
      upgrade(
        JSON.parse(s, (key, value: unknown) =>
          key === "photos" && Array.isArray(value)
            ? value.filter((v) => photo.safeParse(v).success)
            : value,
        ),
      ),
    ),
  );
export const initial = (): State => ({
  version: 2,
  active: 0,
  notes: [],
  variants: [{ id: "original", name: "Original", actions: {}, edits: {} }],
});
export const copy = (s: State): State => ({
  ...s,
  notes: [...s.notes],
  variants: structuredClone(s.variants),
});
export const check = (s: State) => schema.parse(s);
export function fork(s: State, name: string) {
  const id = [...crypto.getRandomValues(new Uint32Array(2))].join("-"),
    next = { ...structuredClone(s.variants[s.active]), id, name };
  delete next.by;
  s.active = s.variants.push(next) - 1;
}
export function powered(
  links: { from: string; to: string; kind: string }[],
  id: string,
  actions: Record<string, Action>,
  prefix: string,
) {
  return links
    .filter((l) => l.kind === "power" && l.to === id)
    .every((l) => !!(actions[prefix + l.from] ?? true));
}
export function effective(i: Item, id: string, s: State) {
  return canEdit(i) ? { ...i, ...s.variants[s.active].edits[id] } : i;
}
