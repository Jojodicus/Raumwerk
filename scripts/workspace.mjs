import { mkdirSync } from "node:fs";
for (const name of ["scans", "inbox", "apartment"])
  mkdirSync("references/" + name, { recursive: true });
console.log("Private folders ready in references/");
