import { expect, test } from "vitest";
import {
  check,
  copy,
  fork,
  initial,
  outdated,
  parse,
  type Note,
} from "../src/persistence/state";
const note = (id: string, text: string): Note => ({
  id,
  text,
  photos: ["data:image/png;base64,AAAA"],
  start: {
    room: "studio",
    object: "studio/table",
    local: [0, 0, 0],
    world: [0, 0, 0],
    snapped: false,
  },
});
// The first version kept a copy of every note in each layout.
const old = (active: number, ...notes: object[][]) =>
  JSON.stringify({
    version: 1,
    active,
    variants: notes.map((list, i) => ({
      name: "Layout " + i,
      notes: list,
      actions: {},
      edits: {},
    })),
  });
const photos = (n: number) => ["data:image/png;base64,AAA" + n];
test("copies of a note become one, the active layout first", () => {
  const file = old(1, [note("a", "a"), note("b", "b")], [note("b", "b")]);
  expect(outdated(file)).toBe(true);
  const s = parse(file);
  expect(s.notes.map((n) => n.id)).toEqual(["b", "a"]);
  expect(s.variants.map((v) => v.name)).toEqual(["Layout 0", "Layout 1"]);
  expect(outdated(JSON.stringify(s))).toBe(false);
  expect(parse(JSON.stringify(s))).toEqual(s);
});
test("nothing that differs between copies is lost", () => {
  const texts = parse(
    old(
      0,
      [{ ...note("a", "new"), photos: photos(1) }],
      [{ ...note("a", "old"), photos: photos(2) }],
      [{ ...note("a", "old"), photos: photos(3) }],
    ),
  );
  expect(texts.notes.map((n) => [n.text, n.photos])).toEqual([
    ["new", photos(1)],
    ["old", [...photos(2), ...photos(3)]],
  ]);
  const lengths = parse(
    old(
      0,
      [{ ...note("a", "a"), fieldMeters: 1.31 }],
      [{ ...note("a", "a"), fieldMeters: 1.25 }],
      [note("a", "a")],
    ),
  );
  expect(lengths.notes.map((n) => n.fieldMeters)).toEqual([1.31, 1.25]);
  expect(new Set(lengths.notes.map((n) => n.id)).size).toBe(2);
});
test("a copy is independent and a new layout keeps the source", () => {
  const s = initial();
  s.variants[0].edits.x = { p: [1, 0, 0], yaw: 0 };
  const next = copy(s);
  fork(next, "Draft");
  next.variants[1].edits.x.p[0] = 2;
  next.notes.push(note("a", "a"));
  expect(s.notes).toHaveLength(0);
  expect(s.variants).toHaveLength(1);
  expect(next.variants[0].edits.x.p[0]).toBe(1);
  expect(next.active).toBe(1);
  expect(() => check({ ...next, active: 5 })).toThrow();
});
test("a broken photo is dropped, not the project", () => {
  const s = initial();
  s.notes = [{ ...note("a", "a"), photos: ["data:image/png;base64,"] }];
  expect(parse(JSON.stringify(s)).notes[0]).toMatchObject({
    text: "a",
    photos: [],
  });
  expect(() => parse("{}")).toThrow();
});
test("notes that older files marked as resolved are gone", () => {
  const s = initial(),
    at = {
      room: "studio",
      object: "studio/table",
      local: [0, 0, 0],
      world: [0, 0, 0],
      snapped: false,
    };
  const notes = [true, false, undefined].map((resolved, i) => ({
    id: String(i),
    start: at,
    text: "n" + i,
    photos: [],
    resolved,
  }));
  const read = parse(JSON.stringify({ ...s, notes }));
  expect(read.notes.map((n) => n.id)).toEqual(["1", "2"]);
  expect(read.notes[0]).not.toHaveProperty("resolved");
  expect(check(read)).toEqual(read);
});
