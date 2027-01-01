import { project } from "#project";
import { Vector3, type Group } from "three";
import { Check, Pencil, RotateCcw, Trash2, createElement } from "lucide";
import { looks, type Layer, type Look } from "../core/model";
import { audit } from "../core/audit";
import { pack } from "../persistence/photos";
import { parse, fork, type State } from "../persistence/state";
import { apartment } from "../rooms/assembly";
import type { Entity } from "../rendering/entities";
import { glb, save } from "./export";
import type { Layouts } from "./layouts";
import { flow, swap } from "./motion";
import {
  copyText,
  el,
  field,
  iconButton,
  make,
  preference,
  toast,
  wake,
} from "./ui";
// What each view leaves out.
const popover = (id: string) => el(id) as HTMLElement;
export function menus(
  plan: Layouts,
  model: Group,
  list: Entity[],
  visit: (at: Vector3) => void,
  album: {
    adopt: (s: State) => State;
    photo: (name: string) => Promise<string | undefined>;
  },
  // Layouts lie in a file on this computer, too.
  shared: () => boolean,
) {
  // Layouts: pointing at a row shows it, a click keeps it.
  const rows = el("layoutList");
  function changes(index: number) {
    const v = plan.state.variants[index];
    return new Set([
      ...Object.keys(v.edits),
      ...(v.removed ?? []),
      ...(v.additions ?? []).map((a) => a.id),
    ]);
  }
  // The row under the pointer, and a list that waits while it is clicked.
  let pointed: number | undefined,
    waiting = false,
    pressed = false;
  rows.addEventListener("pointerdown", () => (pressed = true), true);
  for (const type of ["pointerup", "pointercancel"])
    addEventListener(type, () => (pressed = false), true);
  function rename(index: number) {
    const input = make("input", {
      type: "text",
      maxLength: 48,
      value: plan.state.variants[index].name,
    });
    input.setAttribute("aria-label", "Layout name");
    const finish = (keep: boolean) => {
      input.onblur = null;
      const name = input.value.trim();
      if (keep && name && name !== plan.state.variants[index].name)
        plan.change((s) => {
          s.variants[index].name = name;
        });
      else rebuild();
    };
    input.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") finish(true);
      if (ev.key === "Escape") {
        ev.preventDefault();
        finish(false);
      }
    };
    input.onblur = () => {
      // The click that ends the renaming may be meant for another button.
      waiting = pressed;
      finish(true);
      if (waiting)
        addEventListener(
          "pointerup",
          () =>
            setTimeout(() => {
              waiting = false;
              rebuild();
            }),
          { once: true },
        );
    };
    rows.children[index].replaceChildren(input);
    input.select();
  }
  function rebuild() {
    const { variants, active } = plan.state;
    swap(el("layoutName"), variants[active].name);
    if (waiting) return;
    const next = variants.map((v, index) => {
      const count = changes(index).size;
      const choose = make(
        "button",
        {
          type: "button",
          className: "choice",
          onclick: () => {
            popover("layouts").hidePopover();
            if (index !== active) plan.open(index);
          },
        },
        createElement(Check),
        make("span", {}, make("b", { textContent: v.name })),
        make("em", {
          textContent: count || "",
          title: count + " changed",
        }),
      );
      choose.setAttribute("aria-pressed", String(index === active));
      choose.onfocus = choose.onpointerenter = () => {
        pointed = index;
        plan.look(index);
        wake();
      };
      choose.onblur = choose.onpointerleave = () => {
        pointed = undefined;
        plan.look();
        wake();
      };
      const row = make("li", {}, choose);
      row.dataset.id = v.id;
      if (count || Object.keys(v.actions).length)
        row.append(
          iconButton(RotateCcw, "Undo all changes in " + v.name, () => {
            plan.change((s) => {
              const target = s.variants[index];
              delete target.additions;
              delete target.removed;
              target.edits = {};
              target.actions = {};
            });
            toast("Changes undone", ["Undo", plan.undo]);
          }),
        );
      if (index)
        row.append(
          iconButton(Pencil, "Rename " + v.name, () => rename(index)),
          iconButton(Trash2, "Delete " + v.name, () => {
            plan.change((s) => {
              s.variants.splice(index, 1);
              if (s.active >= index) s.active--;
            });
            toast(v.name + " deleted", ["Undo", plan.undo]);
          }),
        );
      return row;
    });
    flow(rows, () => rows.replaceChildren(...next));
  }
  plan.listen(rebuild);
  popover("layouts").addEventListener("toggle", () => {
    pointed = undefined;
    plan.look();
    rebuild();
  });
  el("fork").onclick = () => {
    const name = plan.unused(plan.variant.name + " copy");
    plan.change((s) => fork(s, name.slice(0, 48)));
    rename(plan.state.active);
  };
  // What is visible.
  let shown: Look = "everything";
  const look = (): { hide: Layer[]; mark: Layer[] } => looks[shown];
  const lamps = field("showLamps");
  for (const button of el("shows").querySelectorAll<HTMLElement>("button"))
    button.onclick = () => {
      shown = button.dataset.show as Look;
      for (const b of el("shows").querySelectorAll<HTMLElement>("button"))
        b.setAttribute("aria-pressed", String(b === button));
      el("show").classList.toggle("on", shown !== "everything");
      wake();
    };
  // Project files.
  const files = popover("project");
  el("title").textContent = project.title;
  // The assistant builds homes. This starts the conversation.
  el("own").hidden = project.badge !== "DEMO";
  el("own").onclick = async () => {
    files.hidePopover();
    const words =
      "Build my home: three rooms, about 60 m². Living room, bedroom and a small bathroom off a hall.";
    toast(
      (await copyText(words))
        ? "Copied. Paste it to your assistant and describe your home"
        : `Tell your assistant: ${words}`,
    );
  };
  el("backup").onclick = async () => {
    files.hidePopover();
    save(JSON.stringify(await pack(plan.state, album.photo)), "json");
  };
  el("glb").onclick = () => {
    void glb(model);
    files.hidePopover();
  };
  el("open").onclick = () => field("file").click();
  field("file").onchange = async () => {
    const file = field("file").files?.[0];
    if (!file) return;
    field("file").value = "";
    files.hidePopover();
    let next;
    try {
      next = album.adopt(parse(await file.text()));
    } catch {
      toast("Not a Raumwerk backup");
      return;
    }
    if (plan.change((s) => Object.assign(s, next)))
      toast("Backup opened", ["Undo", plan.undo]);
  };
  el("previewScan").onclick = () => field("scanFile").click();
  field("scanFile").onchange = async () => {
    const file = field("scanFile").files?.[0];
    if (!file) return;
    field("scanFile").value = "";
    files.hidePopover();
    const { preview } = await import("./scan");
    await preview(file);
  };
  el("helpButton").onclick = () => {
    files.hidePopover();
    el<HTMLDialogElement>("help").showModal();
  };
  // Clashes in the rooms as modelled. Each click shows the next one.
  let findings: ReturnType<typeof audit> = [],
    flag = -1;
  files.addEventListener("beforetoggle", (ev) => {
    if ((ev as ToggleEvent).newState !== "open") return;
    el("privacy").textContent =
      (project.badge === "DEMO" ? "Demo · saved " : "Saved ") +
      (shared()
        ? "on this computer, for all your devices"
        : "only in this browser");
  });
  const developer = new URLSearchParams(location.search).has("dev");
  popover("visibility").addEventListener("beforetoggle", (ev) => {
    if (!developer || (ev as ToggleEvent).newState !== "open") return;
    // Takes a moment, so not while the app starts.
    if (!findings.length) findings = audit(apartment);
    el("clashes").hidden = !findings.length;
    el("clashCount").textContent = String(findings.length);
  });
  el("clashes").onclick = () => {
    popover("visibility").hidePopover();
    flag = (flag + 1) % findings.length;
    visit(new Vector3(...findings[flag].at));
    toast(findings[flag].items.join(" + "));
  };
  el("developer").hidden = !developer;
  const height = preference<number>("eye", 1.65);
  const eyes = field("height");
  eyes.value = String(Math.round(height.value * 100));
  eyes.onchange = () => {
    const value = Math.min(200, Math.max(100, +eyes.value || 165));
    eyes.value = String(value);
    height.value = value / 100;
  };
  // Dialogs close when the area around them is clicked.
  for (const dialog of document.querySelectorAll("dialog"))
    dialog.addEventListener("click", (ev) => {
      if (ev.target !== dialog) return;
      const b = dialog.getBoundingClientRect();
      if (
        ev.clientX < b.left ||
        ev.clientX > b.right ||
        ev.clientY < b.top ||
        ev.clientY > b.bottom
      )
        dialog.close();
    });
  rebuild();
  return {
    get height() {
      return height.value;
    },
    // Things to point out: what a layout changes, or every installation.
    marked(): Entity[] {
      if (pointed !== undefined && plan.state.variants[pointed]) {
        const changed = changes(pointed);
        return list.filter((e) => changed.has(e.id));
      }
      return list.filter((e) => look().mark.includes(e.item.layer));
    },
    flagged: () =>
      flag < 0 ? [] : list.filter((e) => findings[flag].ids.includes(e.id)),
    unflag() {
      flag = -1;
    },
    get names() {
      return field("showNames").checked;
    },
    get pins() {
      return field("showPins").checked;
    },
    // Another layout is shown for a moment.
    get comparing() {
      return pointed !== undefined && pointed !== plan.state.active;
    },
    hides: (e: Entity) =>
      look().hide.includes(e.item.layer) ||
      (!lamps.checked && e.item.layer === "Lighting" && !!e.item.light),
  };
}
