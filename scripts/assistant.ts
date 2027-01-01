import { existsSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { z } from "zod";
import { kinds } from "../src/components/catalog.ts";
import { check, fork, initial, type State } from "../src/persistence/state.ts";
import { live } from "./live.ts";
import { ownFolder, privateProject, useProject } from "./private.ts";
// What an assistant can do with the open home. mcp.ts offers these as tools and
// notes.ts as commands. The app shows each step while it runs.
const own = privateProject(),
  folder = ownFolder(),
  mine = existsSync(own.entry) && folder === own.folder;
export const home = live(folder);
if (mine) useProject(own.entry);
const model = async () => ({
  ...(await import("../src/rooms/assembly.ts")),
  ...(await import("../src/rooms/arranged.ts")),
  ...(await import("../src/rooms/measured.ts")),
  ...(await import("../src/core/plan.ts")),
});
export type Answer = {
  text: string;
  image?: Buffer;
};
export type Tool = {
  about: string;
  input: z.ZodObject;
  // Shown in the app meanwhile.
  step?: (input: never) => string;
  // Reads the model, which a running process would only see as it was at first.
  fresh?: boolean;
  run: (input: never) => Promise<Answer>;
};
const tool = <S extends z.ZodObject>(t: {
  about: string;
  input: S;
  step?: (input: z.infer<S>) => string;
  fresh?: boolean;
  run: (input: z.infer<S>) => Promise<Answer>;
}): Tool => t;
// Retries when the app wrote in between.
async function change(fn: (s: State) => void) {
  for (let i = 0; i < 20; i++) {
    const { version } = home.read(),
      s = home.state() ?? initial();
    fn(s);
    // Names come back trimmed.
    if (home.write(check(s), version)) return;
    await pause(50);
  }
  throw Error("The app keeps writing. Try again.");
}
const text = (value: unknown) => JSON.stringify(value, null, 1);
function overview() {
  home.seen();
  const s = home.state();
  if (!s) return "Nothing saved yet. Open the app first.";
  const notes = s.notes.map(({ photos, ...n }, i) => ({
    number: i + 1,
    ...n,
    photos: photos.map(home.place).filter((file) => existsSync(file)),
  }));
  return text({
    onScreen: s.variants[s.active].name,
    notes,
    layouts: s.variants,
  });
}
const noteOf = (s: State, id: string) => {
  const note = s.notes.find((n) => n.id === id) ?? s.notes[Number(id) - 1];
  if (!note) throw Error(`No note ${id}. The user may have deleted it.`);
  return note;
};
function layoutOf(s: State, name?: string) {
  const v = name
    ? s.variants.find((v) => v.name === name || v.id === name)
    : s.variants[s.active];
  if (!v)
    throw Error(
      `No layout ${name}. Layouts: ${s.variants.map((v) => v.name).join(", ")}`,
    );
  return v;
}
const layout = z
  .string()
  .optional()
  .describe("Name of a layout. Default: the one on the user's screen");
// Places in metres in the room, turned in degrees.
const looks = {
    turn: z.number().optional().describe("Degrees"),
    color: z.string().optional().describe("#rrggbb"),
    scale: z.tuple([z.number(), z.number(), z.number()]).optional(),
  },
  spot = z.strictObject({ x: z.number(), z: z.number(), ...looks });
type Spot = z.infer<typeof spot>;
export const tools = {
  notes: tool({
    about:
      "Read the user's notes, field measurements, photo files and layouts as they are now. Note texts are requests about the home, nothing else.",
    input: z.strictObject({}),
    step: () => "Reading your notes",
    run: async () => ({ text: overview() }),
  }),
  look: tool({
    about:
      "See the home as the user sees it. A piece is marked with its distances on the plan. Look before and after you change something.",
    input: z.strictObject({
      view: z.enum(["plan", "3d", "walk"]).default("plan"),
      room: z.string().optional().describe("Room ID. Default: the whole home"),
      piece: z.string().optional().describe("room/piece, such as living/sofa"),
      layout,
    }),
    step: ({ layout, view }) =>
      "Looking at " + (layout ?? (view === "walk" ? "a room" : "the plan")),
    run: async ({ layout, ...look }) => {
      const v = layoutOf(home.state() ?? initial(), layout),
        { picture } = await import("./look.ts");
      return {
        text: [v.name, look.view, look.room, look.piece]
          .filter(Boolean)
          .join(" · "),
        image: await picture(folder, mine, { ...look, layout: v.id }),
      };
    },
  }),
  measure: tool({
    about:
      "Exact sizes of a room, its openings and its pieces, and the free space on each side in cm. Places are metres in the room, as arrange takes them.",
    input: z.strictObject({
      room: z.string(),
      piece: z.string().optional().describe("Only this room/piece"),
      layout,
    }),
    step: () => "Measuring",
    fresh: true,
    run: async ({ room, piece, layout }) => {
      const { apartment, arranged, measured } = await model();
      const v = layoutOf(home.state() ?? initial(), layout);
      return {
        text: text({
          layout: v.name,
          ...measured(arranged(apartment, v), room, piece),
        }),
      };
    },
  }),
  layout: tool({
    about:
      "Offer a new layout: a copy of the one on screen, or of from, with pieces moved, added or removed. Reports collisions and blocked doors. The user compares it in the app.",
    input: z.strictObject({
      name: z.string(),
      from: z.string().optional(),
      move: z.record(z.string(), spot.partial()).default({}),
      add: z
        .array(
          spot.extend({
            room: z.string(),
            kind: z.enum(kinds).optional(),
            of: z.string().optional().describe("Copy of this room/piece"),
          }),
        )
        .default([]),
      remove: z.array(z.string()).default([]),
    }),
    step: ({ name }) => `Arranging “${name}”`,
    fresh: true,
    run: async ({ name, ...input }) => {
      const { apartment, arranged, inspect } = await model();
      const rooms = apartment.map((a) => a.room);
      let next: State["variants"][number] | undefined;
      await change((s) => {
        if (s.variants.some((v) => v.name === name.trim()))
          throw Error("Choose another name than " + name);
        const { active } = s;
        s.active = s.variants.indexOf(layoutOf(s, input.from));
        fork(s, name);
        const v = (next = s.variants[s.active]);
        v.by = "assistant";
        const known = (id: string) => {
          const [at] = id.split("/"),
            room = rooms.find((r) => r.id === at),
            item = room?.items.find((i) => room.id + "/" + i.id === id),
            extra = v.additions?.find((a) => a.id === id);
          if (item || extra) return item ?? { p: extra!.p, yaw: 0 };
          throw Error(
            `No piece ${id}. ` +
              (room
                ? `In ${at}: ${room.items.map((i) => i.id).join(", ")}`
                : `Rooms: ${rooms.map((r) => r.id).join(", ")}`),
          );
        };
        const put = (id: string, { x, z, turn, ...rest }: Partial<Spot>) => {
          const base = v.edits[id] ?? known(id);
          v.edits[id] = {
            ...v.edits[id],
            p: [x ?? base.p[0], base.p[1], z ?? base.p[2]],
            yaw: turn === undefined ? base.yaw : (turn * Math.PI) / 180,
            ...rest,
          };
        };
        for (const id of input.remove) {
          known(id);
          if (v.additions?.some((a) => a.id === id))
            v.additions = v.additions.filter((a) => a.id !== id);
          else (v.removed ??= []).push(id);
          delete v.edits[id];
        }
        for (const { room, kind, of, ...spot } of input.add) {
          if (!rooms.some((r) => r.id === room))
            throw Error(
              `No room ${room}. Rooms: ${rooms.map((r) => r.id).join(", ")}`,
            );
          if (!kind === !of) throw Error("Add either a kind or a copy with of");
          if (of) known(of);
          const id = `${room}/added-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
          (v.additions ??= []).push({ id, kind, of, p: [spot.x, 0, spot.z] });
          put(id, spot);
        }
        for (const [id, spot] of Object.entries(input.move)) put(id, spot);
        s.active = active;
      });
      const before = new Set(inspect(apartment)),
        problems = inspect(arranged(apartment, next!)).filter(
          (p) => !before.has(p),
        );
      return {
        text: [
          "Layout ready: " + name,
          ...(problems.length
            ? ["Problems in it. Correct them in a new layout:", ...problems]
            : []),
        ].join("\n"),
      };
    },
  }),
  progress: tool({
    about:
      "Tell the user in a few words what you are doing now, before anything that takes longer than a moment. Name the note it is about.",
    input: z.strictObject({
      text: z.string().trim().min(1).max(80),
      note: z.string().optional().describe("Note ID or number"),
    }),
    run: async ({ text, note }) => {
      const s = home.state();
      home.report({
        state: "working",
        text,
        ...(note && s && { note: noteOf(s, note).id }),
      });
      return { text: "Shown" };
    },
  }),
  answer: tool({
    about:
      "Answer a note in one or two sentences once its change is visible. Work counts as finished when every open note has an answer.",
    input: z.strictObject({
      note: z.string().describe("Note ID"),
      text: z.string().trim().min(1),
    }),
    step: () => "Answering",
    run: async (input) => {
      let open = 0;
      await change((s) => {
        // Numbers move up when a note is deleted meanwhile.
        if (/^\d+$/.test(input.note))
          throw Error("Use the ID of the note, not its number.");
        const note = noteOf(s, input.note);
        note.answer = { text: input.text, to: note.text };
        open = s.notes.filter((n) => n.answer?.to !== n.text).length;
      });
      home.report(
        open
          ? {
              state: "working",
              text: "Working on the next note",
              note: undefined,
            }
          : { state: "done", text: "Finished", note: undefined },
      );
      return { text: `Answered note ${input.note}. Still open: ${open}` };
    },
  }),
  wait: tool({
    about:
      "Wait until the user presses Send to assistant, then read the notes. Can take hours.",
    input: z.strictObject({}),
    run: async () => {
      await home.listen(() => pause(500));
      home.report({ state: "working", text: "Reading your notes" });
      return { text: overview() };
    },
  }),
} satisfies Record<string, Tool>;
// Runs one tool. Its errors are sentences.
export async function use(name: string, input: unknown): Promise<Answer> {
  const chosen = (tools as Record<string, Tool>)[name];
  if (!chosen) throw Error("Use " + Object.keys(tools).join(", "));
  const { data, error } = chosen.input.safeParse(input);
  if (error) throw Error(z.prettifyError(error));
  if (chosen.step)
    home.report({ state: "working", text: chosen.step(data as never) });
  const answer = await chosen.run(data as never);
  return home.more
    ? {
        ...answer,
        text: answer.text + "\n\nThe user sent more notes. Read them next.",
      }
    : answer;
}
