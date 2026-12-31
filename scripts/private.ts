import { existsSync } from "node:fs";
import { resolve } from "node:path";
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
