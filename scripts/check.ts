import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { privateProject } from "./private.ts";
// Types, geometry and tests of your own home, or of the demo without one.
const { name, entry, folder } = privateProject(),
  own = !!process.env.RAUMWERK_PROJECT || existsSync(entry);
const run = (title: string, ...args: string[]) =>
  new Promise<boolean>((done) => {
    const child = spawn("pnpm", ["exec", ...args], {
      shell: process.platform === "win32",
    });
    let text = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (part) => (text += part));
    child.on("close", (code) => {
      console.log((code ? "✗ " : "✓ ") + title + (code ? "\n" + text : ""));
      done(!code);
    });
  });
if (own && !existsSync(entry))
  throw Error(`No private project. Run pnpm workspace ${name}`);
console.log(own ? "Checking references/" + name : "Checking the demo");
const passed = await Promise.all([
  run("Geometry", "node", "scripts/model.ts", ...(own ? ["--own"] : [])),
  run("Types", "tsc", ...(own ? ["-p", folder + "/tsconfig.json"] : [])),
  run("Tests", "vitest", "run", ...(own ? ["--mode", "private"] : [])),
]);
if (passed.includes(false)) process.exitCode = 1;
