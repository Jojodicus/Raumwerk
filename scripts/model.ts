import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { privateProject } from "./private.ts";
// Checks the geometry of the demo, or of your own home with --own.
if (process.argv[2] === "--own") {
  const url = pathToFileURL(privateProject().require().entry).href;
  registerHooks({
    resolve: (name, context, next) =>
      name === "#project" ? { url, shortCircuit: true } : next(name, context),
  });
}
try {
  const { apartment } = await import("../src/rooms/assembly.ts"),
    { inspect } = await import("../src/core/plan.ts");
  const found = inspect(apartment);
  if (found.length) throw Error(found.join("\n"));
  console.log(apartment.map((x) => x.room.name).join(", "));
} catch (error) {
  const { message, stack = "" } = error as Error;
  // The line of the model that led here.
  const line = stack.match(
    /(?:references|rooms\/(?:demo|project))[^)\s]+/,
  )?.[0];
  console.error(message + (message.includes("\n") || !line ? "" : `\n${line}`));
  process.exitCode = 1;
}
