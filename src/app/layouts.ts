import {
  effective,
  fork,
  check,
  copy,
  type Action,
  type Note,
  type State,
} from "../persistence/state";
import { same } from "../persistence/merge";
import type { storage } from "../persistence/storage";
import type { Entity } from "../rendering/entities";
import type { Kind } from "../components/catalog";
import { swingsTowards, type V } from "../core/model";
import { play } from "./motion";
import { el, hush, say, toast, wake } from "./ui";
export type Placement = { p?: V; yaw?: number; scale?: V; color?: string };
type Edit = State["variants"][number]["edits"][string];
// Saved layouts, their history and an unsaved look at a change.
export function layouts(
  store: Awaited<ReturnType<typeof storage>>,
  ensure: (s: State) => Entity[],
) {
  let state = store.state,
    preview: State | undefined,
    latest: { key?: string; at: number } | undefined,
    flushing = false;
  const undo: State[] = [],
    redo: State[] = [],
    listeners: (() => void)[] = [],
    pending: (() => void)[] = [];
  // Unsaved typing goes first, so that history keeps its order.
  function flush() {
    if (flushing) return;
    flushing = true;
    for (const save of pending) save();
    flushing = false;
  }
  function refresh() {
    preview = undefined;
    ensure(state);
    for (const listener of listeners) listener();
    wake();
  }
  // Quick changes with the same key form one undo step.
  function change(fn: (s: State) => void, key?: string) {
    flush();
    const draft = copy(state);
    try {
      fn(draft);
      check(draft);
    } catch {
      peek();
      toast("Out of range");
      return false;
    }
    // Messages about earlier changes, and their undo, no longer apply.
    hush();
    store.write(draft);
    const at = performance.now();
    if (!key || key !== latest?.key || at - latest.at > 1500) undo.push(state);
    latest = { key, at };
    if (undo.length > 40) undo.shift();
    redo.length = 0;
    state = draft;
    refresh();
    return true;
  }
  function step(from: State[], to: State[]) {
    flush();
    if (!from.length) return;
    hush();
    to.push(state);
    state = from.pop()!;
    latest = undefined;
    store.write(state);
    refresh();
  }
  function peek(s?: State) {
    if (preview === s) return;
    preview = s;
    ensure(s ?? state);
    wake();
  }
  const variant = () => state.variants[state.active];
  function unused(name: string) {
    const names = state.variants.map((v) => v.name);
    let next = name;
    for (let n = 2; names.includes(next); n++) next = name + " " + n;
    return next;
  }
  // The original is a reference. Its first change starts a draft.
  function edit(fn: (v: State["variants"][number]) => void, key?: string) {
    const name = state.active ? undefined : unused("Draft");
    const done = change((s) => {
      if (name) fork(s, name);
      fn(s.variants[s.active]);
    }, key);
    if (done && name) {
      // The button changes from Original to the draft.
      play(
        el("layout"),
        { background: ["#17704f", "#17704f", ""], color: ["#fff", "#fff", ""] },
        { duration: 1600 },
      );
      say("Now editing " + name);
    }
    return done;
  }
  function placed(e: Entity, next: Placement): Edit {
    const i = effective(e.item, e.id, state);
    const merged: Edit = {
      ...variant().edits[e.id],
      p: i.p,
      yaw: i.yaw,
      ...next,
    };
    merged.yaw = Math.atan2(Math.sin(merged.yaw), Math.cos(merged.yaw));
    merged.p = merged.p.map((n) => +n.toFixed(4)) as V;
    if (!merged.color) delete merged.color;
    if (!merged.scale || merged.scale.every((n) => Math.abs(n - 1) < 1e-4))
      delete merged.scale;
    return merged;
  }
  const current = (e: Entity) =>
    variant().actions[e.id] ??
    (e.item.initiallyExtended || e.item.action === "switch");
  return {
    get state() {
      return state;
    },
    get shown() {
      return preview ?? state;
    },
    get peeking() {
      return !!preview;
    },
    get variant() {
      return variant();
    },
    get undoable() {
      return !!undo.length;
    },
    get redoable() {
      return !!redo.length;
    },
    listen(fn: () => void) {
      listeners.push(fn);
    },
    before(fn: () => void) {
      pending.push(fn);
    },
    // Adds, replaces or deletes a note.
    note(id: string, next?: Note, key?: string) {
      return change((s) => {
        const { notes } = s,
          index = notes.findIndex((n) => n.id === id);
        if (index < 0) notes.push(next!);
        else notes.splice(index, 1, ...(next ? [next] : []));
      }, key);
    },
    refresh,
    change,
    // Brings in changes made elsewhere, below everything done here.
    // Another tab's state keeps the layout it chose as the last one.
    rebase(fn: (s: State) => State, tab?: State) {
      flush();
      for (const steps of [undo, redo]) steps.splice(0, 40, ...steps.map(fn));
      state = fn(state);
      const at = tab
        ? state.variants.findIndex((v) => v.id === tab.variants[tab.active].id)
        : -1;
      store.write(at < 0 ? state : { ...state, active: at }, !!tab);
      refresh();
    },
    edit,
    unused,
    undo: () => step(undo, redo),
    redo: () => step(redo, undo),
    // Shows another layout without choosing it.
    look: (index?: number) =>
      peek(
        index === undefined || index === state.active
          ? undefined
          : { ...state, active: index },
      ),
    // Shows a placement without saving it.
    try(e: Entity, next?: Placement) {
      if (!next) return peek();
      const variants = state.variants.slice(),
        v = variant();
      variants[state.active] = {
        ...v,
        edits: { ...v.edits, [e.id]: placed(e, next) },
      };
      peek({ ...state, variants });
    },
    place(e: Entity, next: Placement, key?: string) {
      const value = placed(e, next);
      if (same(value, placed(e, {}))) {
        peek();
        return true;
      }
      return edit((v) => {
        v.edits[e.id] = value;
      }, key);
    },
    // Takes a kind from the catalog or an existing piece.
    add(
      room: string,
      from: { kind?: Kind; of?: string },
      p: V,
      like?: Placement,
    ) {
      const id = `${room}/added-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
      const done = edit((v) => {
        (v.additions ??= []).push({ id, ...from, p });
        if (like) v.edits[id] = { yaw: 0, ...like, p };
      }, "add:" + id);
      return done ? id : undefined;
    },
    restore(id: string) {
      edit((v) => {
        v.removed = v.removed?.filter((r) => r !== id);
      });
    },
    // Looking at another layout changes nothing, so there is nothing to undo.
    open(index: number) {
      flush();
      hush();
      state = { ...state, active: index };
      store.write(state);
      refresh();
    },
    remove(e: Entity) {
      return edit((v) => {
        if (e.added) v.additions = v.additions?.filter((a) => a.id !== e.id);
        else (v.removed ??= []).push(e.id);
        delete v.edits[e.id];
      });
    },
    // A two-way door opens away from the viewer. Without one it steps through
    // closed, one side and the other side.
    toggle(e: Entity, viewer?: { toArray(): number[] }) {
      if (!e.item.action) return;
      const on = current(e);
      let next: Action = !on;
      if (e.item.swing === "both") {
        if (viewer)
          next =
            !on &&
            (swingsTowards(e.item, viewer.toArray() as V) ? "back" : true);
        else if (on === true) next = "back";
      }
      // Using the home is not editing it. Every step of the history takes the
      // new position, so undo never moves a door.
      flush();
      const { id } = variant(),
        known = new Set(state.variants.map((v) => v.id));
      const set = (s: State, ids: (string | undefined)[]): State => ({
        ...s,
        variants: s.variants.map((v) =>
          ids.includes(v.id)
            ? { ...v, actions: { ...v.actions, [e.id]: next } }
            : v,
        ),
      });
      // A draft shares its doors with the layout it started from.
      undo.forEach((s, i) => {
        const here = s.variants.some((v) => v.id === id);
        undo[i] = set(s, [here ? id : s.variants[s.active].id]);
      });
      redo.forEach((s, i) => {
        const at = s.variants[s.active].id;
        redo[i] = set(s, [id, known.has(at) ? undefined : at]);
      });
      state = set(state, [id]);
      store.write(state);
      refresh();
    },
    active: (e: Entity) => !!current(e),
    prompt(e: Entity, viewing = false) {
      const on = current(e);
      if (e.item.action === "extend") return on ? "Fold" : "Extend";
      if (e.item.action === "switch")
        return on ? "Turn off light" : "Turn on light";
      if (e.item.swing === "both" && on === true && !viewing)
        return "Swing to the other side";
      return (on ? "Close " : "Open ") + e.item.name.toLowerCase();
    },
  };
}
export type Layouts = ReturnType<typeof layouts>;
