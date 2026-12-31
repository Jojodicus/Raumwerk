import type { storage } from "../persistence/storage";
import { merge, same } from "../persistence/merge";
import { named } from "../persistence/photos";
import type { State } from "../persistence/state";
import type { Layouts } from "./layouts";
import { toast } from "./ui";
// Keeps the layouts in step with the file next to the model, where other
// devices and the assistant read and write them. Pages without that file, such
// as a published demo, stay on their own.
export function live(
  plan: Layouts,
  store: Awaited<ReturnType<typeof storage>>,
  // Not while something is being dragged.
  busy: () => boolean,
  news: (what: { notes: string[]; layouts: string[] }) => void,
  // The connection appeared.
  connected: () => void,
) {
  // The last state this tab and the others of this browser had in common.
  let common = plan.state;
  let base = store.base,
    version = "",
    // The state that needs no more sending.
    settled: State | undefined,
    there = false,
    // A page without the file never gets one.
    alone = false,
    running: Promise<void> | undefined,
    timer = 0;
  function adopt(theirs: State) {
    const mine = plan.state;
    if (base && same(theirs, base)) return;
    const answers = (s: State) =>
      new Map(s.notes.map((n) => [n.id, n.answer?.text]));
    const old = answers(mine),
      known = mine.variants.map((v) => v.id);
    // Earlier steps get the changes too, so undo never takes them back.
    const from = base;
    plan.rebase((s) => merge(from, s, theirs));
    news({
      notes: [...answers(theirs)].flatMap(([id, text]) =>
        text && text !== old.get(id) ? [id] : [],
      ),
      layouts: theirs.variants
        .filter((v) => v.by === "assistant" && !known.includes(v.id))
        .map((v) => v.id),
    });
  }
  function agree(s: State, at: string) {
    base = s;
    version = at;
    store.agree(s, plan.state);
  }
  // Pictures go first and only once, so nobody sees a note without them.
  const held = new Set<string>();
  async function lend() {
    for (const name of named(plan.state)) {
      if (held.has(name)) continue;
      const data = await store.own(name);
      if (data) {
        const put = await fetch("./live/photos/" + name, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        if (!put.ok) throw Error("Not shared");
      }
      held.add(name);
    }
  }
  const send = (body: string) =>
    fetch("./live", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": version },
      body,
      keepalive: body.length < 60000,
    });
  async function round() {
    const got = await fetch("./live", {
      headers: { Accept: "application/json", "If-None-Match": version },
    });
    if (got.status !== 304) {
      if (!got.headers.get("Content-Type")?.includes("json")) {
        there = false;
        alone = true;
        return;
      }
      const body = (await got.json()) as {
        version: string;
        state?: State;
        missing?: string[];
      };
      if (body.state) for (const name of named(body.state)) held.add(name);
      for (const name of body.missing ?? []) held.delete(name);
      if (!there) {
        there = true;
        connected();
      }
      if (busy()) return;
      if (body.state) {
        const theirs = body.state;
        adopt(theirs);
        agree(theirs, body.version);
        // Another device may look at another layout.
        if (same({ ...plan.state, active: 0 }, { ...theirs, active: 0 }))
          settled = plan.state;
      } else version = body.version;
    }
    if (busy()) return;
    await lend();
    const mine = plan.state;
    if (mine === settled) return;
    if (base && same(mine, base)) {
      settled = mine;
      return;
    }
    const put = await send(JSON.stringify(mine));
    if (put.ok) {
      agree(mine, ((await put.json()) as { version: string }).version);
      settled = mine;
    }
    // Someone was faster. Their change is joined first.
    else if (put.status === 409) version = "";
    else throw Error("Not shared");
  }
  // The server may be stopped for a while. Two misses in a row count.
  let missed = 0;
  function reached(ok: boolean) {
    if (ok && missed > 1) toast("Shared again");
    missed = ok ? 0 : missed + 1;
    if (missed === 2 && there)
      toast("Not shared right now. Changes stay in this browser");
  }
  const sync = () =>
    alone
      ? Promise.resolve()
      : (running ??= round()
          .then(() => reached(true))
          .catch(() => reached(false))
          .finally(() => (running = undefined)));
  plan.listen(() => {
    common = plan.state;
    clearTimeout(timer);
    timer = window.setTimeout(() => void sync(), 300);
  });
  setInterval(() => {
    if (there && !document.hidden) void sync();
  }, 1500);
  addEventListener("focus", () => void sync());
  // Outlives the closed page, up to the size browsers allow.
  addEventListener("pagehide", () => {
    if (!there || plan.state === settled) return;
    const body = JSON.stringify(plan.state);
    if (body.length < 60000) void send(body).catch(() => undefined);
  });
  void sync();
  return {
    // Another tab saved. Its changes join this one, below its undo steps.
    hear(theirs: State) {
      const from = common;
      if (!same(theirs, plan.state))
        plan.rebase((s) => merge(from, s, theirs), true);
    },
    get connected() {
      return there;
    },
    // Tells a waiting assistant that the notes are ready.
    async call() {
      await sync();
      await sync();
      try {
        const got = await fetch("./live", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        return ((await got.json()) as { heard: boolean }).heard;
      } catch {
        toast("The server has stopped");
        return false;
      }
    },
  };
}
