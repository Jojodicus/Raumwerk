import { project as home } from "#project";
import * as T from "three";
import { Check, X } from "lucide";
import type { Layouts } from "./layouts";
import { photo, type Anchor, type Note } from "../persistence/state";
import { apartment } from "../rooms/assembly";
import type { Entity } from "../rendering/entities";
import { transform } from "../core/model";
import { cm, dock, project, sheet, undock } from "./overlay";
import { length, midpoint, pinLayer } from "./pins";
import { copyText, el, field, iconButton, make, say, toast, wake } from "./ui";
function describe(a: Anchor) {
  const room = apartment.find((x) => x.room.id === a.room)?.room;
  const object = room?.items.find((i) => room.id + "/" + i.id === a.object);
  return (room?.name ?? a.room) + " · " + (object?.name ?? "added piece");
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
// Drawn again at a sensible size, which also leaves the location behind.
async function shrink(file: File) {
  try {
    const picture = await createImageBitmap(file),
      scale = Math.min(1, 2000 / Math.max(picture.width, picture.height));
    const canvas = make("canvas", {
      width: Math.max(1, Math.round(picture.width * scale)),
      height: Math.max(1, Math.round(picture.height * scale)),
    });
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    return photo.safeParse(canvas.toDataURL("image/jpeg", 0.88)).data;
  } catch {
    return undefined;
  }
}
// Requests to the assistant, pinned to the place they are about. Everything is
// saved while typing.
export function notebook(
  plan: Layouts,
  locate: (point: T.Vector3, room: string) => void,
  settle: () => void,
  link: { connected: () => boolean; call: () => Promise<boolean> },
  album: {
    keep: (data: string) => string;
    photo: (name: string) => Promise<string | undefined>;
  },
) {
  const request = "Review my notes";
  const records = () => plan.state.notes;
  // An answer counts until the note says something else.
  const review = (n: Note) =>
    n.answer?.to === n.text ? n.answer.text : home.noteReviews?.[n.id]?.summary;
  const done = (n: Note) =>
    n.resolved ?? home.noteReviews?.[n.id]?.addressed ?? false;
  const state = (n: Note) =>
    done(n) ? "done" : review(n) ? "answered" : "open";
  const paintPins = pinLayer(open);
  let draft: Note | undefined,
    dirty = false,
    touched = false,
    timer = 0;
  const card = el("card"),
    journal = el("journal"),
    text = el<HTMLTextAreaElement>("comment");
  const worth = (n: Note) =>
    !!(n.text.trim() || n.photos.length || n.end || n.fieldMeters);
  function commit() {
    clearTimeout(timer);
    if (!draft || !dirty) return;
    dirty = false;
    // An emptied note keeps its place until it is closed.
    if (known(draft) || worth(draft))
      plan.note(draft.id, structuredClone(draft), "note:" + draft.id);
  }
  const deleted = new Set<string>();
  const known = (n: Note) => records().some((r) => r.id === n.id);
  plan.before(commit);
  function touch() {
    dirty = touched = true;
    clearTimeout(timer);
    timer = window.setTimeout(commit, 600);
  }
  // Back to the list when the note was opened there and covered it.
  let listed = false;
  function close() {
    commit();
    const last = draft;
    draft = undefined;
    // Only what was emptied here goes away.
    if (last && touched && known(last) && !worth(last)) discard(last);
    touched = false;
    if (last && listed) list(true);
    listed = false;
    // Hidden fields keep the keyboard until the next frame.
    text.blur();
    card.hidden = true;
    wake();
  }
  addEventListener("pagehide", commit);
  function photos() {
    el("previews").replaceChildren(
      ...(draft?.photos ?? []).map((name, i) => {
        const picture = make("img", { alt: "Photo " + (i + 1) });
        void album.photo(name).then((src) => {
          if (src) picture.src = src;
        });
        const view = make(
          "button",
          { type: "button", title: "View photo" },
          picture,
        );
        view.onclick = () => {
          const dialog = el<HTMLDialogElement>("photo");
          dialog.querySelector("img")!.src = picture.src;
          dialog.showModal();
        };
        return make(
          "div",
          {},
          view,
          iconButton(X, "Remove photo", () => {
            draft?.photos.splice(i, 1);
            touch();
            photos();
          }),
        );
      }),
    );
  }
  function open(n: Note) {
    if (draft?.id !== n.id) {
      close();
      undock(card);
      settle();
    }
    draft = structuredClone(n);
    const index = records().findIndex((r) => r.id === n.id);
    const fresh = index < 0;
    card.hidden = false;
    el("cardTitle").textContent = n.end
      ? cm(length(n))
      : "Note " + (fresh ? records().length + 1 : index + 1);
    el("anchor").textContent = describe(n.start);
    el("review").hidden = !review(n);
    el("reviewText").textContent = review(n) ?? "";
    text.value = n.text;
    text.placeholder = review(n)
      ? "Reply, or mark it as done"
      : n.end
        ? "What is this distance for?"
        : "What should change here?";
    el("fieldRow").hidden = !n.end;
    field("field").value = n.fieldMeters
      ? String(+(n.fieldMeters * 100).toFixed(1))
      : "";
    el("resolveText").textContent = fresh
      ? "Save"
      : done(n)
        ? "Reopen"
        : "Done";
    photos();
    wake();
    if (fresh) text.focus({ preventScroll: true });
  }
  text.oninput = () => {
    if (!draft) return;
    draft.text = text.value;
    // An answer to a finished note opens it again.
    if (done(draft)) draft.resolved = false;
    if (known(draft)) el("resolveText").textContent = "Done";
    touch();
  };
  field("field").oninput = () => {
    if (!draft) return;
    const value = +field("field").value;
    draft.fieldMeters = value > 0 ? value / 100 : undefined;
    touch();
  };
  field("images").onchange = async () => {
    const current = draft;
    if (!current) return;
    const files = Array.from(field("images").files ?? []);
    field("images").value = "";
    for (const file of files) {
      if (!["image/jpeg", "image/webp", "image/png"].includes(file.type)) {
        toast("Use JPEG, PNG or WebP");
        continue;
      }
      const data = await shrink(file);
      if (!data) {
        toast("This photo cannot be read");
        continue;
      }
      const name = album.keep(data);
      if (draft?.id === current.id) {
        draft.photos.push(name);
        touch();
        photos();
      } else if (!deleted.has(current.id)) {
        // The note was closed in the meantime.
        const kept = records().find((r) => r.id === current.id) ?? current;
        plan.note(current.id, { ...kept, photos: [...kept.photos, name] });
      }
    }
  };
  function resolve(n: Note) {
    commit();
    const current = records().find((r) => r.id === n.id)!,
      resolved = !done(current);
    plan.note(n.id, { ...current, resolved });
    if (resolved) toast("Note done", ["Undo", plan.undo]);
  }
  function discard(n: Note) {
    deleted.add(n.id);
    plan.note(n.id);
    toast("Note deleted", ["Undo", plan.undo]);
  }
  el("resolve").onclick = () => {
    const current = draft!,
      finish = known(current) && worth(current);
    close();
    if (finish) resolve(current);
  };
  el("deleteNote").onclick = () => {
    const current = draft!;
    deleted.add(current.id);
    dirty = false;
    clearTimeout(timer);
    draft = undefined;
    close();
    if (known(current)) discard(current);
  };
  el("closeCard").onclick = close;
  card.onkeydown = (ev) => {
    if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) close();
  };
  const notes = el("notes");
  function list(show: boolean) {
    journal.hidden = !show;
    notes.setAttribute("aria-expanded", String(show));
    document.body.classList.toggle("reading", show);
    if (show) journal.focus({ preventScroll: true });
    else if (journal.contains(document.activeElement)) notes.focus();
    wake();
  }
  el("firstNote").onclick = () => {
    list(false);
    el("pin").click();
  };
  notes.onclick = () => list(!!journal.hidden);
  el("closeJournal").onclick = () => list(false);
  function rebuild() {
    const all = records().map((note, i) => ({
      note,
      number: i + 1,
      state: state(note),
    }));
    const count = all.filter((n) => n.state !== "done").length;
    el("noteCount").textContent = count ? String(count) : "";
    for (const kind of ["answered", "open", "done"]) {
      const some = all.filter((n) => n.state === kind);
      el(kind + "Group").hidden = !some.length;
      el(kind + "Count").textContent = String(some.length);
      el(kind + "List").replaceChildren(
        ...some.map(({ note, number }) => {
          const entry = make(
            "button",
            {
              type: "button",
              onclick: () => {
                const small = sheet();
                if (small) list(false);
                locate(midpoint(note), note.start.room);
                open(note);
                listed = small;
              },
            },
            make("em", { textContent: String(number) }),
            make(
              "span",
              {},
              make("b", {
                textContent:
                  note.text.trim() ||
                  (note.end ? cm(length(note)) : "Photo note"),
              }),
              make("small", {
                textContent: [
                  describe(note.start),
                  note.end && cm(length(note)),
                  note.photos.length &&
                    note.photos.length +
                      (note.photos.length === 1 ? " photo" : " photos"),
                ]
                  .filter(Boolean)
                  .join(" · "),
              }),
              ...(review(note)
                ? [make("q", { textContent: review(note)! })]
                : []),
            ),
          );
          const row = make("li", {}, entry);
          if (kind !== "done")
            row.append(
              iconButton(Check, "Mark note " + number + " as done", () =>
                resolve(note),
              ),
            );
          return row;
        }),
      );
    }
    el("emptyNotes").hidden = !!all.length;
    el("send").hidden = !count || !link.connected();
    // Something is new, so it can be sent again.
    el("sendText").textContent = "Send to assistant";
    el("send").classList.remove("sent");
    if (!draft || dirty) return;
    // The open note follows undo and the list.
    const saved = records().find((n) => n.id === draft!.id);
    if (saved && JSON.stringify(saved) !== JSON.stringify(draft)) open(saved);
    else if (!saved && worth(draft)) {
      draft = undefined;
      card.hidden = true;
    }
  }
  plan.listen(rebuild);
  // The assistant reads the shared file. A waiting one is called directly.
  el("send").onclick = async () => {
    close();
    const heard = await link.call(),
      copied = !heard && (await copyText(request));
    el("sendText").textContent = heard
      ? "Your assistant is on it"
      : copied
        ? "Copied. Paste it to your assistant"
        : `Tell your assistant: ${request}`;
    el("send").classList.add("sent");
    say(el("sendText").textContent);
  };
  return {
    close,
    get active() {
      return draft;
    },
    get listed() {
      return !journal.hidden;
    },
    hideList: () => list(false),
    showList: () => list(true),
    rebuild,
    create(a: Anchor, b?: Anchor) {
      const note: Note = {
        id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
        start: a,
        text: "",
        photos: [],
      };
      if (b) {
        note.end = b;
        note.modelMeters = length(note);
      }
      open(note);
      if (b) {
        dirty = true;
        commit();
      }
    },
    paint(
      camera: T.Camera,
      show: boolean,
      room: string,
      reachable: (p: T.Vector3) => boolean,
    ) {
      const all = records().map((note, i) => ({
        note,
        number: i + 1,
        state: state(note),
      }));
      if (draft && !all.some((n) => n.note.id === draft!.id))
        all.push({ note: draft, number: all.length + 1, state: "open" });
      paintPins(
        all.filter(
          ({ note, state: s }) =>
            note.id === draft?.id ||
            (show && s !== "done" && (!room || room === note.start.room)),
        ),
        camera,
        draft?.id,
        reachable,
      );
      if (!draft || card.hidden) return;
      const at = project(midpoint(draft), camera);
      if (at)
        dock(card, [
          { x: at.x - 10, y: at.y - 56 },
          { x: at.x + 10, y: at.y + 8 },
        ]);
    },
  };
}
