import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { parse } from "../src/persistence/state.ts";
const state = parse(
  readFileSync(process.argv[2] ?? "references/inbox/Raumwerk.json", "utf8"),
);
mkdirSync("references/reviews", { recursive: true });
const dir = mkdtempSync("references/reviews/import-");
const review = state.variants.map(({ name, notes }, v) => ({
  name,
  active: state.active === v,
  notes: notes.map(({ photos, ...n }, i) => ({
    ...n,
    photos: photos.map((src, j) => {
      const file = [v, i, j].join("-") + "." + src.slice(11, src.indexOf(";"));
      writeFileSync(
        dir + "/" + file,
        Buffer.from(src.split(",")[1], "base64"),
        { flag: "wx" },
      );
      return file;
    }),
  })),
}));
writeFileSync(dir + "/notes.json", JSON.stringify(review, null, 2));
console.log("Private review saved to", dir);
