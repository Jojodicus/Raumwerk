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
const note = z.strictObject({
  id: z.string(),
  start: point,
  end: point.optional(),
  text: z.string(),
  photos: z.array(
    z.string().regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/),
  ),
  modelMeters: z.number().nonnegative().optional(),
  fieldMeters: z.number().positive().optional(),
});
export type Note = z.infer<typeof note>;
export type Anchor = Note["start"];
// "back" is the second opening direction of a two-way door.
const action = z.union([z.boolean(), z.literal("back")]);
export type Action = z.infer<typeof action>;
const variant = z.strictObject({
  notes: z.array(note).default([]),
  name: z.string().trim().min(1).max(48),
  actions: z.record(z.string(), action),
  edits: z.record(
    z.string(),
    z.strictObject({
      p: z.tuple([num, num, num]),
      yaw: num,
      color: z
        .string()
        .regex(/^#[0-9a-f]{6}$/i)
        .optional(),
    }),
  ),
});
const schema = z
  .strictObject({
    version: z.literal(1),
    active: z.int().nonnegative(),
    variants: z.array(variant).min(1),
  })
  .refine((s) => !!s.variants[s.active]);
export type State = z.infer<typeof schema>;
export const parse = (s: string) => schema.parse(JSON.parse(s));
export const initial = (): State => ({
  version: 1,
  active: 0,
  variants: [{ name: "Original", notes: [], actions: {}, edits: {} }],
});
export function fork(s: State, name: string) {
  const v = structuredClone(s.variants[s.active]);
  v.name = name;
  s.active = s.variants.push(variant.parse(v)) - 1;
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
  return i.editable ? { ...i, ...s.variants[s.active].edits[id] } : i;
}
