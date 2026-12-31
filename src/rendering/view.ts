import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { Part } from "../core/model.ts";
import { geometry } from "./geometry.ts";
import { shading, accelerated } from "./shading.ts";
// Phones in either orientation. A narrow desktop window keeps full quality.
export const compact = Math.min(screen.width, screen.height) <= 700;
export function view(
  canvas: HTMLCanvasElement,
  focus: { x: number; z: number },
  // Half the width and depth of the plan. Two rooms fit the default distances.
  [across, deep] = [0, 0],
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = !compact;
  renderer.shadowMap.type = T.PCFShadowMap;
  // Shadows are redrawn only after something moves. See main.ts.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // One frame has several passes. Statistics cover all of them.
  renderer.info.autoReset = false;
  const scene = new T.Scene(),
    model = new T.Group();
  scene.background = new T.Color("#20262c");
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.3;
  room.dispose();
  pmrem.dispose();
  const contact = shading(renderer),
    fast = accelerated(renderer);
  const x0 = Math.round(focus.x),
    z0 = Math.round(focus.z);
  const grid = new T.GridHelper(80, 160, 0x333b41, 0x282f35);
  grid.position.set(x0, -0.17, z0);
  // Part of the backdrop. See the compose pass in shading.ts.
  grid.material.depthWrite = false;
  const sun = new T.DirectionalLight("#ffe6c1", 3.4);
  sun.position.set(x0 + 4, 6, z0 - 9);
  sun.target.position.set(x0, 0, z0);
  sun.castShadow = true;
  const wide = Math.max(1, Math.hypot(across, deep) / 5),
    s = 6 * wide;
  sun.position.sub(sun.target.position).multiplyScalar(wide);
  sun.position.add(sun.target.position);
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.008;
  sun.shadow.radius = 3;
  const ambient = new T.HemisphereLight("#f3f6ff", "#d9cbb8", 0.7);
  scene.add(grid, sun, sun.target, ambient, model);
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
  function mesh(b: Part, layer: string) {
    const m = new T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>(
      geometry(b, layer),
    );
    if (b.shape !== "tube") m.position.set(...b.offset);
    if (b.turn) m.rotation.set(...b.turn);
    else m.rotation.z = b.tilt ?? 0;
    // Sockets and handles only cost time in the shadow pass.
    m.castShadow =
      !["sky", "glass", "glow"].includes(b.surface ?? "") &&
      Math.max(...b.size) > 0.12;
    m.receiveShadow = true;
    if (b.surface === "mirror") m.add(reflection(b));
    return m;
  }
  // Reflects from the positive side of the thinnest axis.
  function reflection(b: Part) {
    const [x, y, z] = b.size,
      flat = x < z;
    const w = flat ? z : x;
    const plane = new Reflector(new T.PlaneGeometry(w, y), {
      textureWidth: Math.min(1024, Math.round(w * 1000)),
      textureHeight: Math.min(1024, Math.round(y * 1000)),
      clipBias: 0.001,
      // Neutral in linear light. The default darkens and tints the image.
      color: new T.Color(0.5, 0.5, 0.5),
    });
    plane.position.set(flat ? x / 2 + 0.0008 : 0, 0, flat ? 0 : z / 2 + 0.0008);
    plane.rotation.y = flat ? Math.PI / 2 : 0;
    plane.raycast = () => {};
    plane.userData.transient = true;
    return plane;
  }
  let footprint: [number, number] | undefined;
  function resize() {
    const a = innerWidth / innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.35 : 2));
    renderer.setSize(innerWidth, innerHeight);
    eye.aspect = orbit.aspect = a;
    const h = Math.max(3, 4.9 / a, deep * 1.3, (across + 0.6) / a);

    Object.assign(top, { left: -h * a, right: h * a, top: h, bottom: -h });
    for (const c of [eye, orbit, top]) c.updateProjectionMatrix();
  }
  function preset(x = focus.x, z = focus.z, isolated?: [number, number]) {
    footprint = isolated;
    controls.target.set(x, 0.85, z);
    orbit.position
      .copy(controls.target)
      .add(
        new T.Vector3(3.5, 8, 11).multiplyScalar(
          (isolated ? 1 : wide) *
            Math.max(
              isolated ? 0.76 : 0.9,
              ((isolated ? 0.64 : 1) * (orbit.aspect < 0.7 ? 1.32 : 1.52)) /
                orbit.aspect,
            ),
        ),
      );
    // Reserve room for the wall thickness and fixed header and tools.
    top.zoom = isolated
      ? Math.min(
          (1.84 * top.right) / (isolated[0] + 0.65),
          (2 * top.top * Math.max(0.45, 1 - 245 / innerHeight)) /
            (isolated[1] + 0.65),
        )
      : 1;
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
    preset(controls.target.x, controls.target.z, footprint);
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
    contact.dispose();
    environment.dispose();
    renderer.dispose();
  });
  return {
    scene,
    model,
    grid,
    ambient,
    sun,
    renderer,
    eye,
    orbit,
    top,
    controls,
    planControls,
    preset,
    mesh,
    fast,
    contact: !compact && fast,
    render(camera: T.Camera) {
      renderer.info.reset();
      if (this.contact) contact.render(scene, camera);
      else renderer.render(scene, camera);
    },
  };
}
