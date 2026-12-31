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
  writeFileSync,
} from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { parse, type State } from "../src/persistence/state.ts";
// One file per home holds the layouts and notes. The app, other devices and
// the assistant all read and write it.
const limit = 400 * 1024 * 1024;
export function live(folder: string) {
  const file = folder + "/live.json",
    waiting = folder + "/.waiting";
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
    try {
      return text ? parse(text) : undefined;
    } catch {
      return undefined;
    }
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
  return {
    file,
    waiting,
    read,
    state,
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
        writeFileSync(file + ".tmp", JSON.stringify(next));
        renameSync(file + ".tmp", file);
        return read().version;
      } finally {
        free();
      }
    },
    // An assistant waits while it keeps its mark fresh. Taking it away calls.
    call() {
      const there =
        existsSync(waiting) && Date.now() - statSync(waiting).mtimeMs < 5000;
      rmSync(waiting, { force: true });
      return there;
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
    if (req.method === "GET") {
      const { version } = home.read();
      if (req.headers["if-none-match"] === version) return answer(304);
      return answer(200, { version, state: home.state() });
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
