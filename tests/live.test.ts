import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, expect, test } from "vitest";
import { live, serve } from "../scripts/live";
import { merge } from "../src/persistence/merge";
import {
  fork,
  initial,
  parse,
  type Note,
  type State,
} from "../src/persistence/state";
const note = (id: string, text: string): Note => ({
  id,
  text,
  photos: [],
  start: {
    room: "studio",
    object: "studio/table",
    local: [0, 0, 0],
    world: [0, 0, 0],
    snapped: false,
  },
});
const spot = (x: number) => ({
  p: [x, 0, 0] as [number, number, number],
  yaw: 0,
});
const start = () => {
  const s = initial();
  s.notes = [note("a", "a")];
  fork(s, "Draft");
  s.variants[1].edits = { "studio/table": spot(1), "studio/sofa": spot(1) };
  return s;
};
const changed = (s: State, fn: (s: State) => void) => {
  const next = structuredClone(s);
  fn(next);
  return next;
};
test("changes to different things are joined", () => {
  const base = start();
  const mine = changed(base, (s) => {
    s.variants[1].edits["studio/table"] = spot(2);
    s.notes.push(note("b", "b"));
  });
  const theirs = changed(base, (s) => {
    s.variants[1].edits["studio/sofa"] = spot(3);
    s.notes[0].answer = { text: "Done", to: "a" };
    fork(s, "Lounge");
  });
  const all = merge(base, mine, theirs);
  expect(all.variants.map((v) => v.name)).toEqual([
    "Original",
    "Draft",
    "Lounge",
  ]);
  expect(all.active).toBe(1);
  expect(all.variants[1].edits).toEqual({
    "studio/table": spot(2),
    "studio/sofa": spot(3),
  });
  expect(all.notes.map((n) => [n.id, n.answer?.text])).toEqual([
    ["a", "Done"],
    ["b", undefined],
  ]);
  expect(parse(JSON.stringify(all))).toBeTruthy();
});
test("deleting holds unless the other side changed the thing", () => {
  const base = start();
  const mine = changed(base, (s) => {
    s.notes.length = 0;
    delete s.variants[1].edits["studio/table"];
  });
  expect(merge(base, mine, base).notes).toEqual([]);
  const theirs = changed(base, (s) => {
    s.notes[0].text = "still needed";
  });
  const all = merge(base, mine, theirs);
  expect(all.notes[0].text).toBe("still needed");
  expect(all.variants[1].edits["studio/table"]).toBe(undefined);
});
test("two texts for one note are both kept", () => {
  const base = start(),
    write = (text: string) =>
      changed(base, (s) => {
        s.notes[0].text = text;
      });
  const { text } = merge(base, write("mine"), write("theirs")).notes[0];
  expect(text).toBe("theirs\n\nmine");
});
test("a second device keeps its own layout of the same name", () => {
  const other = changed(start(), (s) => {
    s.variants[1].edits = { "studio/bed": spot(4) };
  });
  const all = merge(undefined, other, start());
  expect(all.variants.map((v) => v.name)).toEqual([
    "Original",
    "Draft",
    "Draft 2",
  ]);
  expect(all.variants[2].edits).toEqual({ "studio/bed": spot(4) });
  expect(merge(undefined, initial(), start()).variants).toHaveLength(2);
});
test("joining twice changes nothing more", () => {
  const base = start(),
    mine = changed(base, (s) => {
      s.variants[1].edits["studio/table"] = spot(2);
    });
  const once = merge(base, mine, base);
  expect(merge(base, once, once)).toEqual(once);
});
let folder: string, server: Server, url: string;
beforeEach(async () => {
  folder = mkdtempSync(tmpdir() + "/raumwerk-");
  server = createServer(serve(folder));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});
afterEach(() => {
  server.close();
  rmSync(folder, { recursive: true });
});
const put = (
  body: string,
  seen: string,
  headers: Record<string, string> = {},
) =>
  fetch(url, {
    method: "PUT",
    body,
    headers: {
      "Content-Type": "application/json",
      Origin: url,
      "If-Match": seen,
      ...headers,
    },
  });
const get = async () =>
  (await fetch(url)).json() as Promise<{ version: string; state?: State }>;
test("the file follows the app and the app the file", async () => {
  expect(await get()).toEqual({ version: "none" });
  const first = start();
  expect((await put(JSON.stringify(first), "none")).status).toBe(200);
  const { version, state } = await get();
  expect(state).toEqual(first);
  expect(
    (await fetch(url, { headers: { "If-None-Match": version } })).status,
  ).toBe(304);
  const home = live(folder);
  expect(home.write(initial(), version)).toBeTruthy();
  expect((await get()).state!.variants).toHaveLength(1);
});
test("nobody replaces what they have not seen", async () => {
  await put(JSON.stringify(start()), "none");
  expect((await put(JSON.stringify(initial()), "none")).status).toBe(409);
  expect((await get()).state!.variants).toHaveLength(2);
});
test("an unreadable file is kept aside", async () => {
  writeFileSync(folder + "/live.json", "{ oops");
  const { version, state } = await get();
  expect(state).toBe(undefined);
  expect((await put(JSON.stringify(start()), version)).status).toBe(200);
  const kept = readdirSync(folder).find((f) =>
    f.startsWith("live-unreadable"),
  )!;
  expect(readFileSync(folder + "/" + kept, "utf8")).toBe("{ oops");
});
test("other sites and broken data are refused", async () => {
  const text = JSON.stringify(start());
  expect(
    (await put(text, "none", { Origin: "https://example.com" })).status,
  ).toBe(403);
  expect((await put(text, "none", { Origin: "null" })).status).toBe(403);
  expect(
    (await put(text, "none", { "Content-Type": "text/plain" })).status,
  ).toBe(403);
  expect((await put("{}", "none")).status).toBe(400);
  expect(readdirSync(folder)).toEqual([]);
});
test("first edits on two devices stay two drafts", () => {
  const base = initial(),
    draft = (x: number) =>
      changed(base, (s) => {
        fork(s, "Draft");
        s.variants[1].edits["studio/table"] = spot(x);
      });
  const all = merge(base, draft(1), draft(2));
  expect(all.variants.map((v) => v.name).sort()).toEqual([
    "Draft",
    "Draft 2",
    "Original",
  ]);
  expect(all.variants[all.active].edits["studio/table"]).toEqual(spot(1));
});
test("a renamed layout keeps changes made elsewhere", () => {
  const base = start();
  const all = merge(
    base,
    changed(base, (s) => {
      s.variants[1].name = "Lounge";
    }),
    changed(base, (s) => {
      s.variants[1].edits["studio/sofa"] = spot(4);
    }),
  );
  expect(all.variants).toHaveLength(2);
  expect(all.variants[1]).toMatchObject({
    name: "Lounge",
    edits: { "studio/sofa": spot(4) },
  });
});
test("a new device opens the layout used last", () => {
  expect(merge(undefined, initial(), start()).active).toBe(1);
});
test("pages of other servers cannot read, earlier versions are kept", async () => {
  await put(JSON.stringify(start()), "none");
  const { version } = await get();
  await put(JSON.stringify(initial()), version);
  expect(
    (await fetch(url, { headers: { Origin: "http://localhost:9999" } })).status,
  ).toBe(403);
  const [kept] = readdirSync(folder + "/live-history");
  expect(
    parse(readFileSync(folder + "/live-history/" + kept, "utf8")).variants,
  ).toHaveLength(2);
});
test("without a common past, different layouts of one name both stay", () => {
  const old = (x: number) =>
    changed(start(), (s) => {
      s.variants[1].id = "name:Draft";
      s.variants[1].name = "Draft";
      s.variants[1].edits["studio/table"] = spot(x);
    });
  const all = merge(undefined, old(1), old(2));
  expect(all.variants.map((v) => v.name)).toHaveLength(3);
  expect(all.variants[all.active].edits["studio/table"]).toEqual(spot(1));
});
test("a damaged browser copy never empties the shared file", () => {
  const all = merge(undefined, initial(), start());
  expect(all.variants).toEqual(
    start().variants.map((v) =>
      expect.objectContaining({ name: v.name, edits: v.edits }),
    ),
  );
});
