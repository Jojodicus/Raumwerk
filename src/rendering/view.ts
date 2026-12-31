import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Part } from "../core/model.ts";
export function view(
  canvas: HTMLCanvasElement,
  focus: { x: number; z: number },
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = innerWidth > 700;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    model = new T.Group();
  scene.background = new T.Color("#20262c");
  const x0 = Math.round(focus.x),
    z0 = Math.round(focus.z);
  const grid = new T.GridHelper(80, 160, 0x333b41, 0x282f35);
  grid.position.set(x0, -0.17, z0);
  const sun = new T.DirectionalLight("#ffe6c1", 3.4);
  sun.position.set(x0 + 4, 6, z0 - 9);
  sun.target.position.set(x0, 0, z0);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.008;
  sun.shadow.radius = 3;
  scene.add(
    grid,
    sun,
    sun.target,
    new T.HemisphereLight("#e6f1ff", "#e4c09a", 1.08),
    model,
  );
  const eye = new T.PerspectiveCamera(72, 1, 0.025, 100),
    orbit = new T.PerspectiveCamera(36, 1, 0.05, 120),
    top = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  const controls = new OrbitControls(orbit, canvas);
  const planControls = new OrbitControls(top, canvas);
  planControls.enabled = false;
  planControls.enableRotate = false;
  planControls.mouseButtons.LEFT = T.MOUSE.PAN;
  planControls.touches.ONE = T.TOUCH.PAN;
  planControls.minZoom = 0.5;
  planControls.maxZoom = 16;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 0.5;
  const materials = new Map<string, T.MeshStandardMaterial>(),
    cube = new T.BoxGeometry(),
    round = new T.CylinderGeometry(0.5, 0.5, 1, 40);
  function material(color: string) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 0.79 }),
      );
    return materials.get(color)!;
  }
  function mesh(b: Part, soft: boolean) {
    let g: T.BufferGeometry =
      soft && !b.round
        ? new RoundedBoxGeometry(...b.size, 2, 0.055)
        : b.round
          ? round
          : cube;
    if (b.shape === "pillow") g = new RoundedBoxGeometry(...b.size, 4, 0.11);
    if (b.shape === "leaf")
      g = new T.SphereGeometry(0.5, 8, 10).scale(...b.size);
    if (b.shape === "pot")
      g = new T.CylinderGeometry(0.5, 0.36, 1, 24).scale(...b.size);
    if (b.shape === "drape") {
      g = new T.PlaneGeometry(b.size[0], b.size[1], 52, 4);
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        a.setZ(i, (Math.sin(a.getX(i) * 105) * b.size[2]) / 2);
        a.setX(i, a.getX(i) * (1 - a.getY(i) * 0.12));
      }
      g.computeVertexNormals();
    }
    const m = new T.Mesh(g, material(b.color));
    if (g === cube || g === round) m.scale.set(...b.size);
    m.position.set(...b.offset);
    m.castShadow = b.surface !== "sky" && b.surface !== "glass";
    m.receiveShadow = true;
    return m;
  }
  function resize() {
    const a = innerWidth / innerHeight;
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, innerWidth < 700 ? 1.35 : 2),
    );
    renderer.setSize(innerWidth, innerHeight);
    eye.aspect = orbit.aspect = a;
    const h = Math.max(3, 4.9 / a);
    Object.assign(top, { left: -h * a, right: h * a, top: h, bottom: -h });
    for (const c of [eye, orbit, top]) c.updateProjectionMatrix();
  }
  function preset(x = focus.x, z = focus.z, isolated = false) {
    controls.target.set(x, 0.85, z);
    orbit.position
      .copy(controls.target)
      .add(
        new T.Vector3(3.5, 8, 11).multiplyScalar(
          Math.max(
            isolated ? 0.76 : 0.9,
            ((isolated ? 0.64 : 1) * (orbit.aspect < 0.7 ? 1.32 : 1.52)) /
              orbit.aspect,
          ),
        ),
      );
    top.zoom = isolated ? Math.min(1.7, top.top / 2.7) : 1;
    top.updateProjectionMatrix();
    top.position.set(x, 14, z);
    top.up.set(0, 0, -1);
    planControls.target.set(x, 0, z);
    planControls.update();
    controls.update();
  }
  resize();
  preset();
  addEventListener("resize", () => {
    resize();
    if (document.activeElement?.matches("input,textarea")) return;
    preset(
      controls.target.x,
      controls.target.z,
      !!document.querySelector<HTMLSelectElement>("#room")?.value,
    );
  });
  addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    controls.dispose();
    planControls.dispose();
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    materials.forEach((m) => m.dispose());
    renderer.dispose();
  });
  return {
    scene,
    model,
    grid,
    renderer,
    eye,
    orbit,
    top,
    controls,
    planControls,
    preset,
    mesh,
    material,
  };
}
