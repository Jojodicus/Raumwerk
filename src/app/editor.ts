import { el, panel } from "./ui";
import {
  effective,
  fork,
  parse,
  type Action,
  type State,
} from "../persistence/state";
import type { Entity } from "../rendering/entities";
import { swingsTowards, type V } from "../core/model";
import { save, glb } from "./export";
import { Box3, Vector3, Mesh, type Group } from "three";
import { apartment } from "../rooms/assembly";
import type { storage } from "../persistence/storage";
export function editor(
  model: Group,
  store: Awaited<ReturnType<typeof storage>>,
) {
  let state = store.state,
    selected: Entity | undefined;
  const undo: State[] = [],
    redo: State[] = [];
  function refresh() {
    el("variants").replaceChildren(
      ...state.variants.map(
        (v, i) => new Option(v.name, String(i), false, i === state.active),
      ),
    );
    el("undo").disabled = !undo.length;
    el("redo").disabled = !redo.length;
    el("where").textContent = state.variants[state.active].name;
    if (selected && !el("object").hidden) select(selected);
  }
  function change(fn: (s: State) => void) {
    const draft = structuredClone(state);
    try {
      fn(draft);
      parse(JSON.stringify(draft));
      store.write(draft);
    } catch {
      alert("Invalid input or storage full");
      return;
    }
    undo.push(state);
    if (undo.length > 40) undo.shift();
    redo.length = 0;
    state = draft;
    refresh();
    return true;
  }
  function restore(from: State[], to: State[]) {
    if (!from.length) return;
    to.push(state);
    state = from.pop()!;
    store.write(state);
    refresh();
  }
  el("undo").onclick = () => restore(undo, redo);
  el("redo").onclick = () => restore(redo, undo);
  el("variants").onchange = () =>
    change((s) => (s.active = +el("variants").value));
  el("fork").onclick = () => {
    const name = prompt("Layout name");
    if (name) change((s) => fork(s, name));
  };
  el("reset").onclick = () => {
    if (confirm("Reset furniture and interactions? Notes will be kept."))
      change((s) => {
        const v = s.variants[s.active];
        v.edits = {};
        v.actions = {};
      });
  };
  el("json").onclick = () => save(JSON.stringify(state, null, 2), "json");
  el("glb").onclick = () => glb(model);
  el("load").onclick = () => el("file").click();
  el("file").onchange = async () => {
    const f = el("file").files?.[0];
    if (f) {
      const text = await f.text();
      change((s) => Object.assign(s, parse(text)));
      el("file").value = "";
    }
  };
  const current = (e: Entity) =>
    state.variants[state.active].actions[e.id] ?? e.item.action === "switch";
  // A two-way door opens away from the viewer. Without one it steps through
  // closed, one side and the other side.
  function toggle(e?: Entity, viewer?: Vector3) {
    if (!e?.item.action) return;
    const on = current(e);
    let next: Action = !on;
    if (e.item.swing === "both") {
      if (viewer)
        next =
          !on &&
          (swingsTowards(e.item, e.g.worldToLocal(viewer).toArray())
            ? "back"
            : true);
      else if (on === true) next = "back";
    }
    change((s) => {
      s.variants[s.active].actions[e.id] = next;
    });
  }
  function promptFor(e: Entity, viewing = false) {
    const on = current(e);
    if (e.item.action === "switch")
      return on ? "Turn off light" : "Turn on light";
    if (e.item.swing === "both" && on === true && !viewing)
      return "Swing to the other side";
    return (on ? "Close " : "Open ") + e.item.name.toLowerCase();
  }
  function translate(e: Entity, dx: number, dz: number) {
    const yaw = apartment.find((a) => a.room.id === e.room.id)!.pose.yaw;
    const i = effective(e.item, e.id, state);
    const round = (v: number) =>
      el("snap").checked
        ? Math.round(v * 20) / 20
        : Math.round(v * 1000) / 1000;
    change((s) => {
      if (!s.active) fork(s, "Draft");
      const edits = s.variants[s.active].edits;
      edits[e.id] = {
        ...edits[e.id],
        yaw: i.yaw,
        p: [
          round(i.p[0] + dx * Math.cos(yaw) - dz * Math.sin(yaw)),
          i.p[1],
          round(i.p[2] + dx * Math.sin(yaw) + dz * Math.cos(yaw)),
        ],
      };
    });
  }
  function select(e?: Entity) {
    selected = e;
    if (!e) {
      el("panel").hidden = true;
      return;
    }
    const i = effective(e.item, e.id, state);
    panel("object", i.name);
    const bounds = new Box3();
    for (const child of e.g.children)
      if (child instanceof Mesh) {
        child.updateMatrix();
        child.geometry.computeBoundingBox();
        bounds.union(
          child.geometry.boundingBox.clone().applyMatrix4(child.matrix),
        );
      }
    const size = bounds.getSize(new Vector3());
    el("metadata").textContent =
      e.room.name +
      " · " +
      i.layer +
      "\nLocal X × Y × Z\n" +
      size
        .toArray()
        .map((x) => x.toLocaleString("en-GB", { minimumFractionDigits: 2 }))
        .join(" × ") +
      " m" +
      (document.body.dataset.mode === "inspect" ? "\n" + e.id : "");
    el("apply").textContent = state.active ? "Apply" : "Apply as draft";
    el("action").hidden = !i.action;
    el("action").textContent = promptFor(e);
    el("action").onclick = () => toggle(e);
    el("edit").hidden = !i.editable || document.body.dataset.mode === "inspect";
    [...i.p, (i.yaw * 180) / Math.PI].forEach(
      (v, j) => (el(["px", "py", "pz", "angle"][j]).value = String(v)),
    );
    el("finish").value = state.variants[state.active].edits[e.id]?.color ?? "";
    el("edit").onsubmit = (event) => {
      event.preventDefault();
      change((s) => {
        if (!s.active) fork(s, "Draft");
        const p = ["px", "py", "pz"].map((k) =>
          el("snap").checked
            ? Math.round(+el(k).value * 20) / 20
            : +el(k).value,
        ) as V;
        s.variants[s.active].edits[e.id] = {
          p,
          yaw: (+el("angle").value * Math.PI) / 180,
          color: el("finish").value || undefined,
        };
      });
    };
  }
  el("close").onclick = () => select();
  refresh();
  return {
    get state() {
      return state;
    },
    get selected() {
      return selected;
    },
    change,
    translate,
    select,
    toggle,
    promptFor,
  };
}
