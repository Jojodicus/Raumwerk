import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { privateProject } from "./private.ts";
const { name, folder, entry } = privateProject(process.argv[2]);
for (const path of ["references/scans", "references/inbox", folder])
  mkdirSync(path, { recursive: true });
// Existing private files always win.
const created = !existsSync(entry);
if (created) {
  cpSync("templates/home", folder, {
    recursive: true,
    force: false,
    errorOnExist: false,
  });
  // Every home saves its layouts under its own key.
  if (name !== "apartment")
    writeFileSync(
      entry,
      readFileSync(entry, "utf8").replace(
        "raumwerk-v1-home",
        "raumwerk-v1-" + name,
      ),
    );
}
const inventory = "references/PRIVATE.md";
if (!existsSync(inventory)) cpSync("templates/PRIVATE.md", inventory);
const inbox = "references/inbox/README.md";
if (!existsSync(inbox)) cpSync("templates/INBOX.md", inbox);
const ignore = "references/.gitignore";
if (!existsSync(ignore)) writeFileSync(ignore, "build/\n");
console.log(
  (created ? "Created" : "Kept") + ` private project references/${name}`,
);
console.log(
  (name === "apartment" ? "" : `RAUMWERK_PROJECT=${name} `) +
    "pnpm dev:private",
);
console.log(
  'It shows a placeholder. Tell your assistant about your home: "Three rooms, about 70 m²."',
);
