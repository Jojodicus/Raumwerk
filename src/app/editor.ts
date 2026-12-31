import { project } from "#project";
import { el, panel } from "./ui";
import {
  reviewedLayout,
  effective,
  fork,
  parse,
  type Action,
  type State,
} from "../persistence/state";
import type { Entity } from "../rendering/entities";
import { canEdit, swingsTowards, type V } from "../core/model";
import { save, glb } from "./export";
import { Box3, Vector3, Mesh, type Group } from "three";
import { apartment } from "../rooms/assembly";
import type { storage } from "../persistence/storage";
export function editor(
  model: Group,
  store: Awaited<ReturnType<typeof storage>>,
  ensure: (s: State) => Entity[],
) {
  let preview: State | undefined;
  let state = reviewedLayout(store.state, project),
    selected: Entity | undefined;
  document.addEventListener(
    "click",
    (event) => {
      if (!preview || !(event.target instanceof Element)) return;
      const button = event.target.closest("button");
      if (
        button &&
        !button.closest("#object") &&
        !button.matches("#orbit,#top,#home")
      )
        preview = undefined;
    },
    true,
  );
  const undo: State[] = [],
    redo: State[] = [];
  function refresh() {
    preview = undefined;
    ensure(state);
    const active = state.variants[state.active];
    if (
      selected &&
      (active.removed?.includes(selected.id) ||
        (selected.added &&
          !active.additions?.some((a) => a.id === selected?.id)))
    )
      select();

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
        delete v.additions;
        delete v.removed;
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
      change((s) => Object.assign(s, reviewedLayout(parse(text), project)));
      el("file").value = "";
    }
  };
  const current = (e: Entity) =>
    state.variants[state.active].actions[e.id] ??
    (e.item.initiallyExtended || e.item.action === "switch");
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
    if (e.item.action === "extend")
      return on ? "Fold back to 4 seats" : "Extend to 6 seats";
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
    preview = undefined;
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
    const saved = state.variants[state.active].edits[e.id];
    const base = size.toArray();
    const dims = ["width", "sizeY", "depth"];
    const canSize = i.layer === "Furniture" || i.layer === "Decoration";
    el("dimensions").hidden = !canSize;
    dims.forEach((key, j) => {
      el(key).disabled = !canSize;
      el(key).value = String(
        +(100 * base[j] * (saved?.scale?.[j] ?? 1)).toFixed(2),
      );
    });
    if (saved?.scale) size.multiply(new Vector3(...saved.scale));
    const inspect = document.body.dataset.mode === "inspect";
    el("editMode").hidden = !(canEdit(i) || i.parent) || !inspect;
    el("editMode").textContent = "Edit this item";
    el("editMode").onclick = () => {
      el("plan").click();
      if (i.parent)
        select(
          ensure(state).find(
            (o) => o.room === e.room && o.item.id === i.parent,
          ),
        );
    };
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
      (inspect ? "\n" + e.id : "") +
      (i.fixedReason ? "\n" + i.fixedReason : "");
    el("apply").textContent = state.active ? "Save changes" : "Save as draft";
    el("action").hidden = !i.action;
    el("action").textContent = promptFor(e);
    el("action").onclick = () => toggle(e);
    el("edit").hidden = !canEdit(i) || document.body.dataset.mode === "inspect";
    [...i.p, (i.yaw * 180) / Math.PI].forEach(
      (v, j) => (el(["px", "py", "pz", "angle"][j]).value = String(v)),
    );
    const form = el("edit") as unknown as HTMLFormElement;
    const finish = el("finish") as unknown as HTMLSelectElement;
    function setTint(value: string) {
      finish.querySelector("[data-custom]")?.remove();
      if (value && !Array.from(finish.options).some((o) => o.value === value)) {
        const custom = new Option("Custom", value);
        custom.dataset.custom = "true";
        finish.add(custom);
      }
      finish.value = value;
      el("tint").value = value || i.parts[0].color;
    }
    setTint(saved?.color ?? "");
    const normalize = (degrees: number) =>
      (((degrees % 360) + 540) % 360) - 180;
    const initialDims = dims.map((k) => el(k).value);
    const scales = [...(saved?.scale ?? [1, 1, 1])] as V;
    function values() {
      const p = ["px", "py", "pz"].map((key, j) => {
        const n = +el(key).value;
        return el("snap").checked && n !== i.p[j] ? Math.round(n * 20) / 20 : n;
      }) as V;
      return {
        p,
        yaw: (+el("angle").value * Math.PI) / 180,
        scale: canSize ? ([...scales] as V) : undefined,
        color: finish.value || undefined,
      };
    }
    function stage() {
      if (!form.checkValidity()) return;
      const v = state.variants[state.active];
      const variants = state.variants.slice();
      variants[state.active] = {
        ...v,
        edits: { ...v.edits, [e!.id]: values() },
      };
      preview = { ...state, variants };
      el("cancelEdit").disabled = false;
      el("apply").textContent = "Save preview";
    }
    el("cancelEdit").disabled = true;
    el("cancelEdit").onclick = () => select(e);
    el("turn").value = String(normalize(+el("angle").value));
    function rotate(angle: number) {
      el("angle").value = String(angle);
      el("turn").value = String(angle);
      stage();
    }
    el("turn").oninput = () => {
      const degrees = +el("turn").value,
        nearest = Math.round(degrees / 15) * 15;
      rotate(Math.abs(degrees - nearest) <= 3 ? nearest : degrees);
    };
    el("angle").oninput = () => {
      el("turn").value = String(normalize(+el("angle").value));
      stage();
    };
    dims.forEach(
      (field, j) =>
        (el(field).oninput = () => {
          scales[j] =
            el(field).value === initialDims[j]
              ? (saved?.scale?.[j] ?? 1)
              : +el(field).value / (100 * base[j]);
          stage();
        }),
    );
    for (const field of ["px", "py", "pz", "snap"]) el(field).oninput = stage;
    el("zero").onclick = () => rotate(0);
    el("turnLeft").onclick = () => rotate(normalize(+el("angle").value - 90));
    el("turnRight").onclick = () => rotate(normalize(+el("angle").value + 90));
    for (const [key, d] of [
      ["smaller", -1],
      ["larger", 1],
    ] as const)
      el(key).onclick = () => {
        const next = scales.map((n) => +(n + d * 0.05).toFixed(12));
        if (next.some((n, j) => n <= 0 || n * base[j] > 20)) return;
        next.forEach((n, j) => (scales[j] = n));
        dims.forEach(
          (key, j) =>
            (el(key).value = String(+(100 * base[j] * scales[j]).toFixed(2))),
        );
        stage();
      };
    finish.onchange = () => {
      setTint(finish.value);
      stage();
    };
    el("tint").onchange = () => {
      setTint(el("tint").value);
      stage();
    };
    el("restoreFinish").hidden = !saved?.color;
    el("restoreFinish").onclick = () =>
      change((s) => {
        delete s.variants[s.active].edits[e.id].color;
      });
    el("remove").onclick = () => {
      if (
        change((s) => {
          if (!s.active) fork(s, "Draft");
          const v = s.variants[s.active];
          if (e.added) v.additions = v.additions?.filter((a) => a.id !== e.id);
          else (v.removed ??= []).push(e.id);
          delete v.edits[e.id];
        })
      )
        select();
    };
    form.onsubmit = (event) => {
      event.preventDefault();
      change((s) => {
        if (!s.active) fork(s, "Draft");
        s.variants[s.active].edits[e.id] = values();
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
    get renderState() {
      return preview ?? state;
    },
    get previewing() {
      return !!preview;
    },
    translate,
    select,
    toggle,
    promptFor,
  };
}
