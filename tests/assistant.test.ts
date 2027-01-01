import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createInterface } from "node:readline";
import { afterEach, beforeEach, expect, test } from "vitest";
import { live } from "../scripts/live";
import { apartment } from "../src/rooms/assembly";
import { measured } from "../src/rooms/measured";
let folder: string;
beforeEach(() => {
  folder = mkdtempSync(tmpdir() + "/raumwerk-");
});
afterEach(() => rmSync(folder, { recursive: true }));
const env = () => ({ ...process.env, RAUMWERK_LIVE: folder });
test("a room measures as built, with free space around its pieces", () => {
  const room = measured(apartment, "studio");
  expect(room.size).toEqual({ x: 460, z: 400, area: 18.4 });
  expect(room.openings?.map((o) => o.type)).toEqual(["door"]);
  const [table] = measured(apartment, "studio", "studio/table").pieces;
  expect(table).toMatchObject({ x: 1.97, z: 2, turn: 0 });
  expect(table.size).toMatchObject({ width: 107, depth: 107 });
  // Up to the wall, the table's own half taken off.
  expect(table.free["+z"]).toBeCloseTo(400 - 200 - 53.5, 1);
  // The second room is turned and shifted. Places stay its own.
  const [bed] = measured(apartment, "sleep", "sleep/bed").pieces;
  expect(bed).toMatchObject({ x: 2.39, z: 2, turn: 0 });
  expect(() => measured(apartment, "attic")).toThrow("Rooms: studio, sleep");
});
test("steps, silence and calls while busy", () => {
  const home = live(folder);
  expect(home.assistant()).toEqual({ listening: false });
  expect(home.call()).toBe("never");
  home.report({ text: "Moving the sofa", note: "a" });
  expect(home.assistant().job).toMatchObject({
    state: "working",
    text: "Moving the sofa",
    note: "a",
  });
  expect(home.call()).toBe("later");
  expect(home.more).toBe(true);
  home.seen();
  expect(home.more).toBe(false);
  home.report({ state: "done", text: "Finished" });
  expect(home.call()).toBe("never");
  // New work does not inherit the old note.
  home.report({ state: "working", text: "Again" });
  expect(home.assistant().job!.note).toBe(undefined);
});
test("hooks follow only the conversation that uses the home", () => {
  const home = live(folder);
  const hook = (session_id: string, hook_event_name: string, tool_name = "") =>
    execFileSync("node", ["scripts/pulse.ts"], {
      env: env(),
      input: JSON.stringify({ session_id, hook_event_name, tool_name }),
    });
  const state = () => home.assistant().job?.state;
  hook("other", "PostToolUse", "Edit");
  expect(state()).toBe(undefined);
  home.report({ state: "working", text: "Reading your notes" });
  hook("a", "PostToolUse", "mcp__raumwerk__notes");
  hook("other", "Stop");
  expect(state()).toBe("working");
  hook("a", "Notification");
  expect(state()).toBe("asks");
  hook("a", "PostToolUse", "Edit");
  expect(state()).toBe("working");
  hook("a", "Stop");
  expect(state()).toBe("done");
});
test("the tools answer over MCP", async () => {
  const { command, args } = (
    JSON.parse(readFileSync(".mcp.json", "utf8")) as {
      mcpServers: { raumwerk: { command: string; args: string[] } };
    }
  ).mcpServers.raumwerk;
  const child = spawn(
    command,
    args.map((a) => a.replace("${CLAUDE_PROJECT_DIR:-.}", ".")),
    { env: env() },
  );
  const lines = createInterface({ input: child.stdout })[
    Symbol.asyncIterator
  ]();
  let id = 0;
  const ask = async (method: string, params: object) => {
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) + "\n",
    );
    const { value } = (await lines.next()) as { value: string };
    return (JSON.parse(value) as { result: unknown }).result as {
      isError?: boolean;
      content: { text: string }[];
      tools: { name: string }[];
    };
  };
  try {
    await ask("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    child.stdin.write(
      '{"jsonrpc":"2.0","method":"notifications/initialized"}\n',
    );
    expect((await ask("tools/list", {})).tools.map((t) => t.name)).toContain(
      "look",
    );
    const good = await ask("tools/call", {
      name: "layout",
      arguments: { name: "Lounge", move: { "studio/table": { x: 2.5 } } },
    });
    expect(good.content[0].text).toContain("Layout ready: Lounge");
    expect(live(folder).state()!.variants[1].name).toBe("Lounge");
    const bad = await ask("tools/call", {
      name: "measure",
      arguments: { room: "attic" },
    });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toContain("Rooms: studio, sleep");
  } finally {
    child.stdin.end();
  }
});
