import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { use } from "./assistant.ts";
// The assistant's tools as commands, for those without MCP. Any tool takes its
// input as JSON: pnpm notes look '{"view":"3d","room":"living"}'
const [command = "notes", ...rest] = process.argv.slice(2),
  [first = "", ...others] = rest;
function input(): unknown {
  if (first.startsWith("{")) return JSON.parse(first);
  if (command === "answer") return { note: first, text: others.join(" ") };
  if (command === "progress") return { text: rest.join(" ") };
  if (command === "layout") {
    if (!others[0])
      throw Error('Use: pnpm notes layout "TV lounge" changes.json');
    return {
      ...(JSON.parse(readFileSync(others[0], "utf8")) as object),
      name: first,
    };
  }
  return {};
}
try {
  const { text, image } = await use(
    command === "show" ? "notes" : command,
    input(),
  );
  console.log(text);
  if (image) {
    const file = `${tmpdir()}/raumwerk-${Date.now()}.jpg`;
    writeFileSync(file, image);
    console.log(file);
  }
} catch (error) {
  // A sentence, not a stack trace.
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  // Its hidden browser would keep the command running.
  if (command === "look") await (await import("./look.ts")).close();
}
