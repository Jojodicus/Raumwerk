import { preference } from "./ui";
// Looking with a captured mouse, as in games. Dragging works whenever the
// pointer is free.
export function gaze(
  canvas: HTMLCanvasElement,
  active: () => boolean,
  changed: () => void,
) {
  const chosen = preference<boolean>("mouselook", false),
    able =
      matchMedia("(any-pointer: fine)").matches &&
      "requestPointerLock" in canvas;
  const held = () => document.pointerLockElement === canvas;
  async function hold() {
    if (!able || !chosen.value || held() || !active()) return;
    try {
      await canvas.requestPointerLock();
    } catch {
      // Refused without a recent click, or right after Escape. The next click
      // on the scene asks again.
    }
    // The view may have changed while the browser decided.
    if (!active()) release();
  }
  function release() {
    if (held()) document.exitPointerLock();
  }
  document.addEventListener("pointerlockchange", changed);
  return {
    able,
    hold,
    release,
    get on() {
      return able && chosen.value;
    },
    get held() {
      return held();
    },
    switch() {
      chosen.value = !chosen.value;
      if (chosen.value) void hold();
      else release();
      changed();
    },
  };
}
export type Gaze = ReturnType<typeof gaze>;
