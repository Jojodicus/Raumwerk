import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const root = resolve(import.meta.dirname, "..");
// RAUMWERK_PROJECT selects a folder under references. Default: apartment.
export function privateProject(name = process.env.RAUMWERK_PROJECT) {
  name ||= "apartment";
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name))
    throw Error("Use lowercase letters, digits and hyphens in project names");
  const folder = root + "/references/" + name;
  const entry = folder + "/model/project.ts";
  return {
    name,
    folder,
    entry,
    model: folder + "/model",
    outDir: root + "/references/build/" + name,
    require() {
      if (!existsSync(entry))
        throw Error(`No private project. Run pnpm workspace ${name}`);
      return this;
    },
  };
}
// Where the open app keeps the layouts: the own home, or the demo without one.
export function ownFolder() {
  const own = privateProject();
  return (
    process.env.RAUMWERK_LIVE ||
    (existsSync(own.entry) ? own.folder : root + "/references/demo")
  );
}
// Lets scripts import the own home in place of the demo.
export function useProject(entry: string) {
  const url = pathToFileURL(entry).href;
  registerHooks({
    resolve: (name, context, next) =>
      name === "#project" ? { url, shortCircuit: true } : next(name, context),
  });
}
