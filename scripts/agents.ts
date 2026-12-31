import {
  existsSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  statSync,
} from "node:fs";
import { resolve, dirname } from "node:path";
import { parse } from "yaml";
import { pathToFileURL } from "node:url";
const required =
  "sort-inbox review-notes create-room modify-room reconstruct-scan reconcile-measurements create-component create-interaction create-material integrate-room validate-model visual-review performance-review implement-feature update-project-state".split(
    " ",
  );
const read = (file: string) => readFileSync(file, "utf8");
function links(path: string) {
  if (statSync(path).isDirectory()) {
    for (const file of readdirSync(path)) links(path + "/" + file);
    return;
  }
  if (!path.endsWith(".md")) return;
  for (const [, ref] of read(path).matchAll(/\]\(([^)]+)\)/g)) {
    if (
      !/^(https?:|mailto:)/.test(ref) &&
      !existsSync(resolve(dirname(path), decodeURI(ref.split("#")[0]) || "."))
    )
      throw Error(path + " broken link " + ref);
  }
}
export function checkBudget(name: string, texts: string[], limit: number) {
  const count = texts.reduce(
    (sum, text) => sum + (text.match(/\S+/g)?.length ?? 0),
    0,
  );
  if (count > limit)
    throw Error(
      name +
        " uses " +
        count +
        "/" +
        limit +
        " words. Replace stale or repeated guidance.",
    );
  return count;
}
export function validateAgents() {
  if (
    !read("GEMINI.md").includes("AGENTS.md") ||
    !read("AGENTS.md").trim() ||
    read("CLAUDE.md").trim() !== "@AGENTS.md"
  )
    throw Error("Missing instructions");
  const names = new Set([
    ...required,
    ...readdirSync(".agents/skills"),
    ...readdirSync(".claude/skills"),
  ]);
  const startup = checkBudget(
    "Session startup",
    ["AGENTS.md", "CLAUDE.md", "GEMINI.md", "docs/status/current.md"].map(read),
    400,
  );
  const skills: string[] = [];
  for (const name of names) {
    const path = ".agents/skills/" + name;
    const link = ".claude/skills/" + name;
    if (readlinkSync(link) !== "../../" + path || !existsSync(link))
      throw Error(link);
    const skill = read(path + "/SKILL.md");
    checkBudget(name, [skill], 180);
    skills.push(skill);
    const header = skill.match(/^---\n([\s\S]+?)\n---\n/);
    const meta = parse(header?.[1] ?? "");
    if (
      meta?.name !== name ||
      typeof meta.description !== "string" ||
      !meta.description.trim()
    )
      throw Error(name);
  }
  for (const path of [
    "README.md",
    "CONTRIBUTING.md",
    "GEMINI.md",
    "AGENTS.md",
    "docs",
    ".agents/skills",
  ])
    links(path);
  const total = checkBudget("Shared skills", skills, 1350);
  console.log(
    "Agent guidance (words) · startup " +
      startup +
      "/400 · skills " +
      total +
      "/1350",
  );
  return names.size;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(validateAgents(), "skills");
