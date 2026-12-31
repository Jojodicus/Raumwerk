import { el } from "./ui";
import { Vector2, type PerspectiveCamera } from "three";
export function input(
  canvas: HTMLCanvasElement,
  eye: PerspectiveCamera,
  walking: () => boolean,
  use: () => void,
  start: { yaw: number; pitch?: number },
) {
  const keys = new Set<string>(),
    stick = el("stick"),
    axis = new Vector2();
  let lastX = 0,
    lastY = 0;
  let yaw = start.yaw,
    pitch = start.pitch ?? 0;
  addEventListener("keydown", (e) => {
    if (
      !walking() ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement
    )
      return;
    keys.add(e.code);
    if (!e.repeat && e.code === "KeyE") use();
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId);
    drag(e);
  };
  function showAxis() {
    stick.style.setProperty("--x", axis.x * 31 + "px");
    stick.style.setProperty("--y", axis.y * 31 + "px");
  }
  function drag(e: PointerEvent) {
    if (stick.hasPointerCapture(e.pointerId)) {
      const b = stick.getBoundingClientRect();
      axis
        .set((e.clientX - b.x - 55) / 44, (e.clientY - b.y - 55) / 44)
        .clampLength(0, 1);
      showAxis();
    }
  }
  stick.onpointermove = drag;
  stick.onlostpointercapture = () => {
    axis.set(0, 0);
    showAxis();
  };
  canvas.onpointerdown = (e) => {
    if (walking()) {
      if (e.pointerType === "mouse") canvas.requestPointerLock?.();
      else {
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      }
    }
  };
  canvas.onpointermove = (e) => {
    if (
      walking() &&
      (document.pointerLockElement ||
        canvas.hasPointerCapture(e.pointerId) ||
        e.buttons)
    ) {
      const touch = e.pointerType !== "mouse";
      const dx = touch ? e.clientX - lastX : e.movementX,
        dy = touch ? e.clientY - lastY : e.movementY;
      lastX = e.clientX;
      lastY = e.clientY;
      yaw -= dx * 0.004;
      pitch = Math.min(1.48, Math.max(-1.48, pitch - dy * 0.004));
    }
  };
  return {
    stop() {
      keys.clear();
      axis.set(0, 0);
      showAxis();
    },
    reset() {
      keys.clear();
      yaw = start.yaw;
      pitch = start.pitch ?? 0;
      axis.set(0, 0);
    },
    direction() {
      eye.rotation.set(pitch, yaw, 0, "YXZ");
      return new Vector2(
        axis.x + Number(keys.has("KeyD")) - Number(keys.has("KeyA")),
        axis.y + Number(keys.has("KeyS")) - Number(keys.has("KeyW")),
      )
        .clampLength(0, 1)
        .rotateAround(new Vector2(), -yaw)
        .multiplyScalar(2.15);
    },
  };
}
