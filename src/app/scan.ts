import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { el } from "./ui";

export async function preview(file: File) {
  const modal = el<HTMLDialogElement>("scanDialog");
  const canvas = modal.querySelector("canvas")!;
  const status = el("scanStatus");
  modal.showModal();
  status.textContent = "";
  modal.classList.add("busy");
  let closed = false;
  modal.onclose = () => {
    closed = true;
  };
  try {
    const buffer = await file.arrayBuffer();
    if (new DataView(buffer).getUint32(0, true) !== 0x46546c67) throw Error();
    const manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!url.startsWith("blob:") && !url.startsWith("data:"))
        throw Error("External data blocked");
      return url;
    });
    const { scene } = await new GLTFLoader(manager).parseAsync(buffer, "");
    if (closed) return;
    const box = new T.Box3().setFromObject(scene, true);
    if (box.isEmpty()) throw Error();
    const centre = box.getCenter(new T.Vector3()),
      radius = box.getBoundingSphere(new T.Sphere()).radius;
    if (!Number.isFinite(radius) || radius <= 0) throw Error();
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setClearColor(0xd5dad5);
    const camera = new T.PerspectiveCamera(48, 1, radius / 1000, radius * 200);
    const orbit = new OrbitControls(camera, canvas);
    orbit.target.copy(centre);
    scene.add(new T.HemisphereLight("#ffffff", "#d6e0ed", 2.4));
    function draw() {
      renderer.render(scene, camera);
    }
    function fit() {
      const { clientWidth: w, clientHeight: h } = canvas;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.position
        .copy(centre)
        .addScaledVector(
          new T.Vector3(0.55, 0.65, 1).normalize(),
          (radius * 2.6) / Math.min(1, camera.aspect),
        );
      orbit.update();
      draw();
    }
    fit();
    orbit.addEventListener("change", draw);
    window.addEventListener("resize", fit);
    status.textContent =
      file.name +
      " · about " +
      box
        .getSize(new T.Vector3())
        .toArray()
        .map((n) => n.toFixed(2))
        .join(" × ") +
      " m";
    modal.onclose = () => {
      window.removeEventListener("resize", fit);
      orbit.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          for (const m of [o.material].flat()) {
            for (const t of Object.values(m))
              if (t instanceof T.Texture) {
                t.image?.close?.();
                t.dispose();
              }
            m.dispose();
          }
        }
      });
      renderer.dispose();
    };
  } catch {
    status.textContent =
      "Could not open this file. Export it as an uncompressed GLB.";
  } finally {
    modal.classList.remove("busy");
  }
}
