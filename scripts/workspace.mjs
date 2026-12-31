import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { privateProject } from "./private.ts";
const { name, folder, entry } = privateProject(process.argv[2]);
for (const path of ["references/scans", "references/inbox", folder])
  mkdirSync(path, { recursive: true });
// Existing private files always win.
const created = !existsSync(entry);
if (created)
  cpSync("templates/home", folder, {
    recursive: true,
    force: false,
    errorOnExist: false,
  });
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
  'Drop photos, plans, scans and ideas into references/inbox. Then tell your assistant: "Sort my inbox."',
);
