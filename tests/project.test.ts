import { expect, test } from "vitest";
import { resolve } from "node:path";
import { project } from "#project";
import { existsSync, readFileSync } from "node:fs";
import config from "../vite.config";
import { project as starter } from "../templates/home/model/project";
import { home } from "../src/rooms/build";
import { assemble } from "../src/rooms/assembly";
import { wallRun } from "../src/components/kit";
import { privateProject } from "../scripts/private";
const load = (mode: string) =>
  (config as (env: object) => { build: { outDir: string }; resolve: object })({
    mode,
    command: "build",
  });
test("the default project is the demo with its original storage key", () => {
  expect(project.badge).toBe("DEMO");
  expect(project.storage).toBe("raumwerk-v1");
  expect(project.rooms.map((r) => r.id)).toEqual(["studio", "sleep"]);
});
test("default builds never resolve private rooms", () => {
  const { build, resolve: r } = load("production");
  expect(build.outDir).toBe(resolve("dist"));
  expect(r).toEqual({ alias: [] });
});
test("private builds stay in ignored references or fail without rooms", () => {
  const local = privateProject();
  if (existsSync(local.entry))
    expect(load("private").build.outDir).toBe(local.outDir);
  else expect(() => load("private")).toThrow("pnpm workspace");
  expect(local.outDir).toContain(resolve("references/build"));
});
test("a single room needs no opening", () => {
  const { rooms } = home({
    title: "Room",
    storage: "test",
    rooms: [{ id: "one", name: "One", width: 4, depth: 3 }],
  });
  expect(assemble(...rooms)[0].pose.p).toEqual([0, 0, 0]);
  expect(starter.storage).not.toBe(project.storage);
});
test("project names cannot leave references", () => {
  expect(privateProject("cabin").outDir).toBe(
    resolve("references/build/cabin"),
  );
  for (const name of ["../src", "a/b", ".."])
    expect(() => privateProject(name)).toThrow();
});
test("references and scans stay out of Git", () => {
  const ignored = readFileSync(".gitignore", "utf8").split("\n");
  expect(ignored).toEqual(expect.arrayContaining(["references/", "scans/"]));
});
test("wall runs place openings off centre and reject overlaps", () => {
  const parts = wallRun(4, 2.5, 0.2, [{ from: 0.5, to: 1.5, sill: 1, top: 2 }]);
  expect(parts.map((b) => b.size[0])).toEqual([0.5, 1, 1, 2.5]);
  expect(parts.at(-1)!.offset[0]).toBe(2.75);
  const gap = { from: 0, to: 1, top: 2 };
  expect(() => wallRun(4, 2.5, 0.2, [gap, gap])).toThrow();
});
