import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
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
  return {
    file,
    waiting,
    read,
    state,
    // Refuses to replace what the writer has not seen. Returns the version.
    write(next: State, seen: string) {
      if (read().version !== seen) return undefined;
      // Never destroys a file it could not understand.
      if (seen !== "none" && !state())
        copyFileSync(file, `${folder}/live-unreadable-${seen}.json`);
      mkdirSync(folder, { recursive: true });
      writeFileSync(file + ".tmp", JSON.stringify(next));
      renameSync(file + ".tmp", file);
      return read().version;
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
// Only pages of this server may write. Other sites cannot forge the origin.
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
      try {
        const version = home.write(
          parse(Buffer.concat(chunks).toString("utf8")),
          String(req.headers["if-match"]),
        );
        answer(version ? 200 : 409, { version });
      } catch {
        answer(400);
      }
    });
  };
}
