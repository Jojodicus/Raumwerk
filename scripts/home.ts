import {
  existsSync,
  mkdirSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { check, fork, initial } from "../src/persistence/state.ts";
import { live } from "./live.ts";
import { privateProject } from "./private.ts";
// What the assistant uses to read and answer. The open app follows at once.
const own = privateProject(),
  folder =
    process.env.RAUMWERK_LIVE ||
    (existsSync(own.entry) ? own.folder : "references/demo"),
  home = live(folder);
const [command = "show", ...rest] = process.argv.slice(2);
// Retries when the app wrote in between.
function change(fn: (s: ReturnType<typeof initial>) => void) {
  for (let i = 0; i < 20; i++) {
    const { version } = home.read(),
      s = home.state() ?? initial();
    fn(s);
    check(s);
    if (home.write(s, version)) return;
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
if (command === "show") show();
else if (command === "answer") {
  const [number, ...words] = rest,
    text = words.join(" ").trim();
  if (!text) throw Error('Use: pnpm home answer 3 "Moved the sofa."');
  change((s) => {
    const note = s.notes[Number(number) - 1];
    if (!note) throw Error("No note " + number);
    note.answer = { text, to: note.text };
    delete note.resolved;
  });
  console.log("Answered note", number);
} else if (command === "layout") {
  const [name, file] = rest;
  if (!file) throw Error('Use: pnpm home layout "TV lounge" changes.json');
  const { from, edits, removed, additions } = JSON.parse(
    readFileSync(file, "utf8"),
  );
  change((s) => {
    if (s.variants.some((v) => v.name === name))
      throw Error("Choose another name than " + name);
    const { active } = s;
    if (from) s.active = s.variants.findIndex((v) => v.name === from);
    if (s.active < 0) throw Error("No layout " + from);
    fork(s, name);
    const next = s.variants[s.active];
    next.by = "assistant";
    for (const [id, edit] of Object.entries(edits ?? {}))
      next.edits[id] = Object.assign(
        { yaw: 0 },
        next.edits[id],
        edit,
      ) as (typeof next.edits)[string];
    if (removed) next.removed = [...(next.removed ?? []), ...removed];
    if (additions) next.additions = [...(next.additions ?? []), ...additions];
    s.active = active;
  });
  console.log("Layout ready:", name);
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
