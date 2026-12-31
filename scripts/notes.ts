import {
  existsSync,
  mkdirSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { kinds } from "../src/components/catalog.ts";
import { check, fork, initial, type State } from "../src/persistence/state.ts";
import { z } from "zod";
import { live } from "./live.ts";
import { privateProject, useProject } from "./private.ts";
// What the assistant uses to read and answer. The open app follows at once.
// Places in metres in the room, turned in degrees.
const looks = {
    turn: z.number().optional(),
    color: z.string().optional(),
    scale: z.tuple([z.number(), z.number(), z.number()]).optional(),
  },
  spot = z.strictObject({ x: z.number(), z: z.number(), ...looks }),
  wishes = z.strictObject({
    from: z.string().optional(),
    move: z.record(z.string(), spot.partial()).default({}),
    add: z
      .array(
        spot.extend({
          room: z.string(),
          kind: z.enum(kinds).optional(),
          of: z.string().optional(),
        }),
      )
      .default([]),
    remove: z.array(z.string()).default([]),
  });
type Spot = z.infer<typeof spot>;
const own = privateProject(),
  folder =
    process.env.RAUMWERK_LIVE ||
    (existsSync(own.entry) ? own.folder : "references/demo"),
  home = live(folder);
const [command = "show", ...rest] = process.argv.slice(2);
// Retries when the app wrote in between.
async function change(fn: (s: State) => void) {
  for (let i = 0; i < 20; i++) {
    const { version } = home.read(),
      s = home.state() ?? initial();
    fn(s);
    // Names come back trimmed. Photos were not checked.
    const { variants } = check(s);
    if (home.write({ ...s, variants }, version)) return;
    await pause(50);
  }
  throw Error("The app keeps writing. Try again.");
}
function show() {
  const s = home.state();
  if (!s) return console.log("Nothing saved yet. Open the app first.");
  const photos = folder + "/photos/";
  const notes = s.notes.map(({ photos: list, ...n }, i) => ({
    number: i + 1,
    ...n,
    photos: list.map((src, j) => {
      mkdirSync(photos, { recursive: true });
      const file = `${photos}${n.id}-${j + 1}.${src.slice(11, src.indexOf(";"))}`;
      writeFileSync(file, Buffer.from(src.split(",")[1], "base64"));
      return file;
    }),
  }));
  console.log(
    JSON.stringify(
      {
        onScreen: s.variants[s.active].name,
        notes: notes.filter((n) => !n.resolved),
        done: notes.filter((n) => n.resolved).map((n) => n.number),
        layouts: s.variants,
      },
      null,
      1,
    ),
  );
}
// A sentence, not a stack trace.
process.on("uncaughtException", (error) => {
  console.error(
    error instanceof z.ZodError ? z.prettifyError(error) : error.message,
  );
  process.exit(1);
});
if (command === "show") show();
else if (command === "answer") {
  const [number, ...words] = rest,
    text = words.join(" ").trim();
  if (!text) throw Error('Use: pnpm notes answer 3 "Moved the sofa."');
  await change((s) => {
    const note =
      s.notes.find((n) => n.id === number) ?? s.notes[Number(number) - 1];
    if (!note) throw Error("No note " + number);
    note.answer = { text, to: note.text };
    delete note.resolved;
  });
  console.log("Answered note", number);
} else if (command === "layout") {
  const [name, file] = rest;
  if (!file) throw Error('Use: pnpm notes layout "TV lounge" changes.json');
  const input = wishes.parse(JSON.parse(readFileSync(file, "utf8")));
  if (existsSync(own.entry) && folder === own.folder) useProject(own.entry);
  const { apartment } = await import("../src/rooms/assembly.ts"),
    { arranged } = await import("../src/rooms/arranged.ts"),
    { inspect } = await import("../src/core/plan.ts");
  const rooms = apartment.map((a) => a.room);
  let next: State["variants"][number] | undefined;
  await change((s) => {
    if (s.variants.some((v) => v.name === name.trim()))
      throw Error("Choose another name than " + name);
    const { active } = s;
    if (input.from)
      s.active = s.variants.findIndex((v) => v.name === input.from);
    if (s.active < 0) throw Error("No layout " + input.from);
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
  console.log("Layout ready:", name);
  const before = new Set(inspect(apartment)),
    problems = inspect(arranged(apartment, next!)).filter(
      (p) => !before.has(p),
    );
  if (problems.length)
    console.log(
      "Problems in it. Correct them in a new layout:\n" + problems.join("\n"),
    );
} else if (command === "wait") {
  // Ends when the user presses "Send to assistant".
  mkdirSync(folder, { recursive: true });
  writeFileSync(home.waiting, "");
  while (existsSync(home.waiting)) {
    utimesSync(home.waiting, new Date(), new Date());
    await pause(500);
  }
  show();
} else throw Error("Use show, answer, layout or wait");
