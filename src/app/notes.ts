import { project } from "#project";
import * as T from "three";
import { el, panel } from "./ui";
import type { editor } from "./editor";
import type { Anchor, Note } from "../persistence/state";
import { apartment } from "../rooms/assembly";
import type { Entity } from "../rendering/entities";
import { transform } from "../core/model";
import { cm, pinLayer, midpoint } from "./pins";
function describe(a: Anchor) {
  const room = apartment.find((x) => x.room.id === a.room)?.room;
  const object = room?.items.find((i) => room.id + "/" + i.id === a.object);
  return (room?.name ?? a.room) + " · " + (object?.name ?? a.object);
}
export function anchor(
  hit: T.Intersection,
  e: Entity,
  camera: T.Camera,
  snap: boolean,
): Anchor {
  const pose = apartment.find((a) => a.room === e.room)!.pose;
  const point = hit.point.clone();
  let snapped = false;
  if (snap && hit.object instanceof T.Mesh) {
    const mesh = hit.object,
      positions = mesh.geometry.attributes.position;
    const source = point.clone().project(camera);
    let radius = matchMedia("(pointer:coarse)").matches ? 15 : 9;
    for (let i = 0; i < positions.count; i++) {
      const vertex = new T.Vector3()
        .fromBufferAttribute(positions, i)
        .applyMatrix4(mesh.matrixWorld);
      if (vertex.distanceTo(hit.point) > 0.18) continue;
      const p = vertex.clone().project(camera);
      const d = Math.hypot(
        ((source.x - p.x) * innerWidth) / 2,
        ((source.y - p.y) * innerHeight) / 2,
      );
      if (d < radius) {
        point.copy(vertex);
        snapped = true;
        radius = d;
      }
    }
  }
  return {
    room: e.room.id,
    object: e.id,
    world: point.toArray(),
    local: transform(
      { p: [0, 0, 0], yaw: -pose.yaw },
      point
        .clone()
        .sub(new T.Vector3(...pose.p))
        .toArray(),
    ),
    snapped,
  };
}
export function notebook(
  edit: ReturnType<typeof editor>,
  camera: () => T.Camera,
  locate: (point: T.Vector3) => void,
  place: () => void,
  show: (note?: Note) => void,
) {
  const records = () => edit.state.variants[edit.state.active].notes;
  const review = (n: Note) => project.noteReviews?.[n.id];
  const resolved = (n: Note) => n.resolved ?? review(n)?.addressed ?? false;
  const list = el("entries"),
    paintPins = pinLayer(open, resolved);
  let draft: Note | undefined, previous: Note[] | undefined;
  function editing() {
    return !!draft && !el("panel").hidden && !el("annotation").hidden;
  }
  let dirty = false;
  el("annotation").oninput = () => {
    dirty = true;
  };
  function leave() {
    if (!editing()) return true;
    if (
      (dirty || el("saveNote").disabled) &&
      !confirm("Discard unsaved note or measurement?")
    )
      return false;
    draft = undefined;
    edit.select();
    show();
    el("notes").focus();
    return true;
  }
  function previews() {
    el("previews").replaceChildren(
      ...(draft?.photos ?? []).map((src, i) => {
        const btn = document.createElement("button"),
          img = new Image();
        img.src = src;
        btn.type = "button";
        btn.title = "View photo";
        img.alt = "Photo " + (i + 1);
        btn.append(img);
        btn.onclick = () => {
          const dialog = document.querySelector<HTMLDialogElement>("#photo")!;
          dialog.querySelector("img")!.src = src;
          dialog.showModal();
        };
        const remove = document.createElement("button");
        remove.type = "button";
        remove.title = "Remove photo";
        remove.textContent = "×";
        remove.onclick = () => {
          dirty = true;
          draft?.photos.splice(i, 1);
          previews();
        };
        const pair = document.createElement("div");
        pair.append(btn, remove);
        return pair;
      }),
    );
  }
  function open(n: Note) {
    edit.select();
    dirty = false;
    draft = structuredClone(n);
    show(n);
    const index = records().findIndex((r) => r.id === n.id);
    panel(
      "annotation",
      (n.end ? "Measurement" : "Note") +
        " " +
        (index < 0 ? records().length + 1 : index + 1),
    );
    el("panel").classList.toggle(
      "left",
      midpoint(n).project(camera()).x > 0.15,
    );
    el("anchor").textContent = [n.start, n.end]
      .filter(Boolean)
      .map((a) => describe(a!) + (a!.snapped ? " · snapped" : ""))
      .join(" → ");
    el("fieldRow").hidden = !n.end;
    const delta = n.end
      ? new T.Vector3(...n.start.world).sub(new T.Vector3(...n.end.world))
      : null;
    el("distance").textContent = delta ? "Model · " + cm(delta.length()) : "";
    el("projection").textContent = delta
      ? "Horizontal " +
        cm(Math.hypot(delta.x, delta.z)) +
        " · Vertical " +
        cm(Math.abs(delta.y))
      : "";
    el("field").value = n.fieldMeters ? String(n.fieldMeters * 100) : "";
    el("comment").value = n.text;
    el("deleteNote").hidden = el("resolve").hidden = index < 0;
    el("review").hidden = !review(n);
    el("review").textContent = review(n)?.summary ?? "";
    el("resolve").textContent = resolved(n) ? "Reopen pin" : "Mark addressed";
    el("resolve").onclick = () => save(false, false, !resolved(n));
    el("panel").scrollTop = 0;
    previews();
    if (index < 0 && !n.end) el("comment").focus({ preventScroll: true });
    else el("heading").focus({ preventScroll: true });
  }
  el("images").onchange = async () => {
    const current = draft;
    if (!current) return;
    const files = Array.from(el("images").files ?? []);
    el("saveNext").disabled = el("saveNote").disabled = true;
    try {
      for (const file of files) {
        if (!["image/jpeg", "image/webp", "image/png"].includes(file.type))
          throw Error();
        const url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        current.photos.push(url);
      }
    } catch {
      alert("Choose JPEG, PNG or WebP.");
    } finally {
      el("images").value = "";
      el("saveNext").disabled = el("saveNote").disabled = false;
      previews();
    }
  };
  function save(remove: boolean, next = false, status?: boolean) {
    if (!draft || el("saveNote").disabled) return;
    const note = {
      ...draft,
      text: el("comment").value,
      resolved: status ?? (dirty && resolved(draft) ? false : draft.resolved),
      fieldMeters:
        draft.end && el("field").value ? +el("field").value / 100 : undefined,
    };
    if (
      edit.change((s) => {
        const notes = s.variants[s.active].notes;
        const index = notes.findIndex((n) => n.id === note.id);
        if (index < 0) {
          if (!remove) notes.push(note);
        } else notes.splice(index, 1, ...(remove ? [] : [note]));
      })
    ) {
      draft = undefined;
      edit.select();
      if (next) place();
      else el("notes").click();
    }
  }
  el("annotation").onsubmit = (ev) => {
    ev.preventDefault();
    save(false, (ev as SubmitEvent).submitter === el("saveNext"));
  };
  el("deleteNote").onclick = () => save(true);
  el("newNote").onclick = place;
  el("handoff").onclick = () => el("json").click();
  el("notes").onclick = () => {
    edit.select();
    show();
    panel("journal", "Notes & measurements");
    el("newNote").focus();
  };
  function rebuild() {
    previous = records();
    el("emptyNotes").hidden = !!previous.length;
    const closed = previous.filter(resolved).length;
    el("archive").hidden = !closed;
    el("archiveCount").textContent = "Addressed · " + closed;
    el("openCount").textContent = previous.length
      ? "Open · " + (previous.length - closed)
      : "";
    list.replaceChildren();
    el("resolvedEntries").replaceChildren();
    previous.forEach((n, i) => {
      const entry = document.createElement("button"),
        title = document.createElement("b"),
        details = document.createElement("span");
      title.textContent =
        i + 1 + " · " + (n.text.trim() || (n.end ? "Measurement" : "Note"));
      details.textContent = [
        describe(n.start),
        review(n)?.summary,
        n.end
          ? cm(
              new T.Vector3(...n.start.world).distanceTo(
                new T.Vector3(...n.end.world),
              ),
            )
          : "",
        n.photos.length
          ? n.photos.length + " photo" + (n.photos.length === 1 ? "" : "s")
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
      entry.append(title, details);
      entry.onclick = () => {
        if (el("room").value && el("room").value !== n.start.room) {
          el("room").value = "";
          el("room").dispatchEvent(new Event("change"));
        }
        locate(midpoint(n));
        open(n);
      };
      (resolved(n) ? el("resolvedEntries") : list).append(entry);
    });
  }
  return {
    editing,
    leave,
    create(a: Anchor, b?: Anchor) {
      open({
        id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
        start: a,
        end: b,
        text: "",
        photos: [],
        modelMeters: b
          ? new T.Vector3(...a.world).distanceTo(new T.Vector3(...b.world))
          : undefined,
      });
    },
    paint(hide: boolean) {
      if (records() !== previous) rebuild();
      paintPins(records(), camera(), hide, editing() ? draft : undefined);
    },
  };
}
