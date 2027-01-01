import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  closeSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  watch,
  writeFileSync,
} from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Assistant, Heard, Job } from "../src/persistence/assistant.ts";
import { label, named, unpack } from "../src/persistence/photos.ts";
import { parse, photo, type State } from "../src/persistence/state.ts";
// One file per home holds the layouts and notes. The app, other devices and
// the assistant all read and write it.
const limit = 400 * 1024 * 1024;
type Saved = Omit<Job, "since" | "quiet"> & {
  started: number;
  at: number;
  // The conversation that does the work, where its hooks tell.
  session?: string;
};
// Without a sign of life for this long, nobody is working any more.
const forgotten = 15 * 60 * 1000;
const picture = /^[0-9a-f]{32}\.(png|jpeg|webp)$/;
export function live(folder: string) {
  const file = folder + "/live.json",
    waiting = folder + "/.waiting",
    more = folder + "/.more",
    desk = folder + "/assistant.json";
  let known: { at: string; text: string; version: string } | undefined;
  function read() {
    if (!existsSync(file)) return { text: "", version: "none" };
    const { mtimeMs, size } = statSync(file),
      at = mtimeMs + "/" + size;
    if (known?.at === at) return known;
    const text = readFileSync(file, "utf8"),
      version = createHash("sha256").update(text).digest("hex").slice(0, 16);
    return (known = { at, text, version });
  }
  function state(): State | undefined {
    const { text } = read();
    let found: State;
    try {
      if (!text) return undefined;
      found = parse(text);
    } catch {
      return undefined;
    }
    return unpack(found, keepPhoto);
  }
  // Pictures are files of their own, named by content.
  const place = (name: string) => folder + "/photos/" + name;
  function keepPhoto(name: string, data: string) {
    if (existsSync(place(name))) return;
    mkdirSync(folder + "/photos", { recursive: true });
    const part = place(name) + "." + process.pid;
    writeFileSync(
      part,
      Buffer.from(data.slice(data.indexOf(",") + 1), "base64"),
    );
    renameSync(part, place(name));
  }
  // The server and the assistant's commands are separate processes.
  function lock() {
    const mark = file + ".lock";
    if (existsSync(mark) && Date.now() - statSync(mark).mtimeMs > 5000)
      rmSync(mark, { force: true });
    try {
      closeSync(openSync(mark, "wx"));
      return () => rmSync(mark, { force: true });
    } catch {
      return undefined;
    }
  }
  // Earlier versions, ten minutes apart at least.
  function keep() {
    const old = folder + "/live-history";
    if (!existsSync(file)) return;
    mkdirSync(old, { recursive: true });
    const all = readdirSync(old).sort(),
      last = Number.parseInt(all.at(-1) ?? "0");
    if (Date.now() - last < 600000) return;
    copyFileSync(file, `${old}/${Date.now()}.json`);
    for (const name of all.slice(0, -19)) rmSync(`${old}/${name}`);
  }
  function saved(): Saved | undefined {
    try {
      const job = JSON.parse(readFileSync(desk, "utf8")) as Saved;
      return Date.now() - job.at < forgotten ? job : undefined;
    } catch {
      return undefined;
    }
  }
  const busy = (job = saved()) => !!job && job.state !== "done";
  function report(next: Partial<Saved>) {
    const old = saved(),
      at = Date.now();
    const job: Saved = {
      state: "working",
      text: "",
      ...old,
      // Finished work does not go on, new work starts.
      ...(!busy(old) && { started: at, note: undefined }),
      ...next,
      at,
    } as Saved;
    mkdirSync(folder, { recursive: true });
    writeFileSync(desk + "." + process.pid, JSON.stringify(job));
    renameSync(desk + "." + process.pid, desk);
  }
  const listening = () => {
    try {
      return Date.now() - statSync(waiting).mtimeMs < 5000;
    } catch {
      return false;
    }
  };
  return {
    file,
    read,
    state,
    place,
    keepPhoto,
    // Refuses to replace what the writer has not seen. Returns the version.
    write(next: State, seen: string) {
      mkdirSync(folder, { recursive: true });
      const free = lock();
      if (!free) return undefined;
      try {
        if (read().version !== seen) return undefined;
        // Never destroys a file it could not understand.
        if (seen !== "none" && !state())
          copyFileSync(file, `${folder}/live-unreadable-${seen}.json`);
        keep();
        writeFileSync(file + ".tmp", JSON.stringify(unpack(next, keepPhoto)));
        renameSync(file + ".tmp", file);
        return read().version;
      } finally {
        free();
      }
    },
    saved,
    report,
    assistant(): Assistant {
      const job = saved(),
        now = Date.now();
      return {
        listening: listening(),
        ...(job && {
          job: {
            state: job.state,
            text: job.text,
            note: job.note,
            since: now - job.started,
            quiet: now - job.at,
          },
        }),
      };
    },
    // An assistant listens while it keeps its mark fresh. Taking it away calls.
    // One that is still busy finds the message when it looks again.
    call(): Heard {
      const there = listening();
      rmSync(waiting, { force: true });
      if (there) report({ state: "working", text: "Reading your notes" });
      else if (busy()) writeFileSync(more, "");
      else return "never";
      return there ? "now" : "later";
    },
    // Sent again while it was busy.
    get more() {
      return existsSync(more);
    },
    seen: () => rmSync(more, { force: true }),
    async listen(pause: () => Promise<unknown>) {
      mkdirSync(folder, { recursive: true });
      if (existsSync(more)) return;
      if (busy()) report({ state: "done" });
      writeFileSync(waiting, "");
      while (existsSync(waiting)) {
        utimesSync(waiting, new Date(), new Date());
        await pause();
      }
    },
    // Tells about every change of the layouts or the assistant.
    follow(tell: (now: { version: string; assistant: Assistant }) => void) {
      mkdirSync(folder, { recursive: true });
      let before = "",
        timer: NodeJS.Timeout | undefined;
      const look = () => {
        timer = undefined;
        const now = { version: read().version, assistant: this.assistant() },
          { listening, job } = now.assistant;
        const key = JSON.stringify([now.version, listening, saved()?.at, !job]);
        if (key === before) return;
        before = key;
        tell(now);
      };
      const watcher = watch(folder, () => (timer ??= setTimeout(look, 30)));
      watcher.on("error", () => undefined);
      // A mark that is no longer kept fresh changes nothing on the disk.
      const check = setInterval(look, 2500);
      look();
      return () => {
        watcher.close();
        clearInterval(check);
        clearTimeout(timer);
      };
    },
  };
}
// Only pages of this server may read or write. Other sites cannot forge the
// origin, and reads within a page carry none.
const foreign = ({ origin, host }: IncomingMessage["headers"]) => {
  try {
    return !!origin && new URL(origin).host !== host;
  } catch {
    return true;
  }
};
export const sameOrigin = (headers: IncomingMessage["headers"]) => {
  try {
    return (
      new URL(headers.origin!).host === headers.host &&
      headers["content-type"] === "application/json"
    );
  } catch {
    return false;
  }
};
export function serve(folder: string) {
  const home = live(folder);
  return (req: IncomingMessage, res: ServerResponse) => {
    const answer = (status: number, body?: object) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(body && JSON.stringify(body));
    };
    if (foreign(req.headers)) return answer(403);
    const [, name] = /^\/photos\/([^/?]+)$/.exec(req.url ?? "") ?? [];
    if (name && !picture.test(name)) return answer(404);
    if (name && req.method === "GET") {
      if (!existsSync(home.place(name))) return answer(404);
      res.setHeader("Content-Type", "image/" + name.split(".")[1]);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
      return res.end(readFileSync(home.place(name)));
    }
    if (req.method === "GET" && req.url === "/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
      });
      const stop = home.follow((now) =>
        res.write(`data: ${JSON.stringify(now)}\n\n`),
      );
      return res.on("close", stop);
    }
    if (req.method === "GET") {
      const { version } = home.read();
      if (req.headers["if-none-match"] === version) return answer(304);
      const state = home.state(),
        missing =
          state && named(state).filter((n) => !existsSync(home.place(n)));
      return answer(200, { version, state, missing });
    }
    if (!sameOrigin(req.headers)) return answer(403);
    if (req.method === "POST") return answer(200, { heard: home.call() });
    if (req.method !== "PUT") return answer(405);
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
    });
    req.on("end", () => {
      if (size > limit) return answer(413);
      if (name)
        try {
          const data = JSON.parse(
            Buffer.concat(chunks).toString("utf8"),
          ) as unknown;
          const { data: good } = photo.safeParse(data);
          if (!good || label(good) !== name) return answer(400);
          home.keepPhoto(name, good);
          return answer(200);
        } catch {
          return answer(500);
        }
      let next: State;
      try {
        next = parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return answer(400);
      }
      try {
        const version = home.write(next, String(req.headers["if-match"]));
        answer(version ? 200 : 409, { version });
      } catch {
        // A full disk or a folder that cannot be written.
        answer(500);
      }
    });
  };
}
