import { canEdit } from "../core/model";
import { cm } from "./pins";
import { anchor, notebook } from "./notes";
import type { Anchor } from "../persistence/state";
import * as T from "three";
import { el, output } from "./ui";
import type { Entity } from "../rendering/entities";
import type { editor } from "./editor";
import type { view } from "../rendering/view";
export function gestures(
  canvas: HTMLCanvasElement,
  v: ReturnType<typeof view>,
  edit: ReturnType<typeof editor>,
  list: Entity[],
  camera: () => T.Camera,
  mode: () => string,
) {
  const ray = new T.Raycaster();
  function pick(x = 0, y = 0) {
    // A click can arrive before the first frame of a newly chosen view.
    camera().updateMatrixWorld();
    ray.setFromCamera(new T.Vector2(x, y), camera());
    const hit = ray.intersectObjects(
      list
        .filter((e) => e.g.visible)
        .flatMap((e) => e.g.children.filter((c) => c.visible)),
    )[0];
    const picked = list.find((o) => o.id === hit?.object.name);
    const table = picked?.item.extension?.table;
    if (picked?.item.parent && mode() === "plan" && !measuring && !placing)
      return {
        hit,
        e: list.find(
          (o) => o.room === picked.room && o.item.id === picked.item.parent,
        ),
      };
    return {
      hit,
      e:
        table && picked?.item.action === "extend"
          ? list.find((o) => o.room === picked.room && o.item.id === table)
          : picked,
    };
  }
  const line = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0x123734, depthTest: false }),
  );
  const points = new T.Points(
    line.geometry,
    new T.PointsMaterial({
      color: 0x12bc8c,
      size: 10,
      sizeAttenuation: false,
      depthTest: false,
    }),
  );
  line.renderOrder = 10;
  points.renderOrder = 11;
  line.frustumCulled = points.frustumCulled = false;
  v.scene.add(line, points);
  let start: Anchor | undefined,
    measuring = false,
    placing = false;
  const book = notebook(
    edit,
    camera,
    (point) => {
      const controls = camera() === v.top ? v.planControls : v.controls;
      controls.object.position.add(point.clone().sub(controls.target));
      controls.target.copy(point);
      controls.update();
      controls.object.updateMatrixWorld();
    },
    () => {
      measure(false);
      edit.select();
      placing = true;
      output.hidden = false;
      el("instruction").textContent = "Pin a note · Tap a surface";
    },
    (n) => {
      measure(false);
      if (n?.end)
        mark(new T.Vector3(...n.start.world), new T.Vector3(...n.end.world));
    },
  );
  function measure(on: boolean) {
    canvas.style.cursor = on ? "crosshair" : "";
    placing = false;
    measuring = on;
    start = undefined;
    output.hidden = !on;
    line.visible = points.visible = false;
    el("measure").classList.toggle("active", on);
    if (on) {
      edit.select();
      el("instruction").textContent = "Pick the first point";
    }
  }
  measure(false);
  el("cancelTool").onclick = () => measure(false);
  // Keep the draft and measurement line when only the camera changes.
  document.addEventListener(
    "click",
    (ev) => {
      if (!(ev.target instanceof Element)) return;
      const button = ev.target.closest("button");
      if (
        !button ||
        button.closest("#annotation,dialog") ||
        button.matches("#saveNote,#orbit,#top,#home,nav .active:not(#plan)")
      )
        return;
      if (!book.leave()) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        return;
      }
      if (!button.matches("#measure")) measure(false);
    },
    true,
  );
  el("measure").onclick = () => measure(!measuring);
  function mark(a: T.Vector3, b: T.Vector3) {
    line.geometry.setFromPoints([a, b]);
    line.visible = points.visible = true;
  }
  const down = new T.Vector2();
  let drag:
    | {
        entity: Entity;
        plane: T.Plane;
        start: T.Vector3;
        linked: { entity: Entity; origin: T.Vector3 }[];
        origin: T.Vector3;
        id: number;
      }
    | undefined;
  let moved = false;
  function cancel() {
    if (drag) {
      drag.entity.g.position.copy(drag.origin);
      for (const child of drag.linked)
        child.entity.g.position.copy(child.origin);
      drag = undefined;
    }
    canvas.style.cursor = "";
  }
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (mode() === "walk" || event.button !== 0) return;
      if (!event.isPrimary) {
        cancel();
        moved = true;
        return;
      }
      down.set(event.clientX, event.clientY);
      moved = false;
      const { hit, e } = pick(
        (event.clientX / innerWidth) * 2 - 1,
        1 - (event.clientY / innerHeight) * 2,
      );
      if (
        !book.editing() &&
        !placing &&
        !measuring &&
        mode() === "plan" &&
        !edit.previewing &&
        e &&
        canEdit(e.item) &&
        hit
      ) {
        event.stopImmediatePropagation();
        canvas.setPointerCapture(event.pointerId);
        drag = {
          entity: e,
          plane: new T.Plane(new T.Vector3(0, 1, 0), -hit.point.y),
          start: hit.point,
          linked: list
            .filter(
              (o) =>
                o.room === e.room &&
                (o.item.parent === e.item.id ||
                  o.item.extension?.table === e.item.id),
            )
            .map((entity) => ({ entity, origin: entity.g.position.clone() })),
          origin: e.g.position.clone(),
          id: event.pointerId,
        };
      }
    },
    true,
  );
  canvas.addEventListener("pointermove", (ev) => {
    if (mode() === "walk") return;
    if (
      ev.buttons &&
      down.distanceTo(new T.Vector2(ev.clientX, ev.clientY)) > 5
    )
      moved = true;
    const { hit, e } = pick(
      (ev.clientX / innerWidth) * 2 - 1,
      1 - (ev.clientY / innerHeight) * 2,
    );
    if (drag && moved && drag.id === ev.pointerId) {
      const point = ray.ray.intersectPlane(drag.plane, new T.Vector3());
      if (point) {
        const d = point.sub(drag.start);
        drag.entity.g.position.copy(drag.origin).add(d);
        for (const child of drag.linked)
          child.entity.g.position.copy(child.origin).add(d);
      }
      canvas.style.cursor = "grabbing";
    } else if (measuring || placing) {
      canvas.style.cursor = "crosshair";
      if (start && hit && e) {
        const a = new T.Vector3(...start.world);
        const end = anchor(hit, e, camera(), !ev.altKey);
        const b = new T.Vector3(...end.world);
        mark(a, b);
        el("instruction").textContent =
          cm(a.distanceTo(b)) + (end.snapped ? " · snapped" : "");
      }
    } else if (book.editing()) canvas.style.cursor = "";
    else
      canvas.style.cursor =
        mode() === "plan" && e && canEdit(e.item)
          ? "grab"
          : e?.item.action
            ? "pointer"
            : "";
  });
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("pointerup", (ev) => {
    if (!drag || drag.id !== ev.pointerId) return;
    const { entity, origin } = drag;
    const delta = entity.g.position.clone().sub(origin);
    cancel();
    if (moved && delta.lengthSq() > 0) {
      edit.translate(entity, delta.x, delta.z);
      edit.select(entity);
    }
  });
  canvas.addEventListener("click", (ev) => {
    if (mode() === "walk" || moved || book.editing()) return;
    const { hit, e } = pick(
      (ev.clientX / innerWidth) * 2 - 1,
      1 - (ev.clientY / innerHeight) * 2,
    );
    if (placing && e && hit) {
      measure(false);
      book.create(anchor(hit, e, camera(), false));
      return;
    }
    if (placing) return;
    if (!measuring)
      return edit.select(
        mode() === "inspect" || (e && canEdit(e.item)) || e?.item.action
          ? e
          : undefined,
      );
    if (!hit || !e) return;
    const a = anchor(hit, e, camera(), !ev.altKey);
    const point = new T.Vector3(...a.world);
    if (!start) {
      start = a;
      mark(point, point);
      el("instruction").textContent =
        (a.snapped ? "Snapped · " : "") + "Pick the second point";
    } else {
      const first = start;
      measure(false);

      book.create(first, a);
    }
  });
  addEventListener("keydown", (ev) => {
    if (document.querySelector("dialog[open]")) return;
    if (ev.key === "Escape") {
      if (!book.leave()) return;
      cancel();
      measure(false);
      edit.select();
    }
    if (
      mode() === "walk" ||
      ev.target instanceof HTMLTextAreaElement ||
      ev.target instanceof HTMLInputElement ||
      !(ev.ctrlKey || ev.metaKey)
    )
      return;
    const key = ev.key.toLowerCase();
    if (["z", "y"].includes(key)) {
      ev.preventDefault();
      el(key === "y" || ev.shiftKey ? "redo" : "undo").click();
    }
  });
  return {
    pick,
    leave: book.leave,
    paint() {
      book.paint(mode() === "walk" || measuring || placing);
      if (!measuring && (el("panel").hidden || el("annotation").hidden))
        line.visible = points.visible = false;
    },
    reset() {
      cancel();
      measure(false);
    },
  };
}
