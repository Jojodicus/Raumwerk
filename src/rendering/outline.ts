import * as T from "three";
import type { Entity } from "./entities";
// Draws a crisp contour around whole objects, on top of either render path.
const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D mask;
  uniform vec2 texel;
  uniform vec3 strong;
  uniform vec3 soft;
  void main() {
    vec2 here = texture2D(mask, vUv).rg, near = here;
    for (int i = 0; i < 16; i++) {
      float a = float(i) * 0.3926991;
      near = max(near, texture2D(mask, vUv + vec2(cos(a), sin(a)) * texel).rg);
    }
    vec2 rim = near * (1.0 - here);
    float selected = max(rim.r, here.r * 0.08), hovered = max(rim.g * 0.9, here.g * 0.1);
    float alpha = max(selected, hovered);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(selected >= hovered ? strong : soft, alpha);
    #include <colorspace_fragment>
  }`;
export function outline(renderer: T.WebGLRenderer) {
  const target = new T.WebGLRenderTarget(1, 1, {
    samples: 4,
    depthBuffer: false,
  });
  const uniforms = {
    mask: { value: target.texture },
    texel: { value: new T.Vector2() },
    strong: { value: new T.Color() },
    soft: { value: new T.Color("#ffffff") },
  };
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  quad.frustumCulled = false;
  const flat = (color: number) =>
    new T.MeshBasicMaterial({
      color,
      toneMapped: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendEquation: T.MaxEquation,
    });
  const red = flat(0xff0000),
    green = flat(0x00ff00);
  const scene = new T.Scene(),
    camera = new T.Camera(),
    size = new T.Vector2(),
    clear = new T.Color();
  function trace(entities: Entity[], material: T.Material) {
    for (const { g, parts } of entities)
      if (g.visible)
        for (const { mesh } of parts) {
          if (!mesh.visible) continue;
          const shape = new T.Mesh(mesh.geometry, material);
          shape.matrixAutoUpdate = false;
          shape.matrix.copy(mesh.matrixWorld);
          scene.add(shape);
        }
  }
  return (
    eye: T.Camera,
    selected: Entity[],
    hovered: Entity[],
    color: string,
  ) => {
    scene.clear();
    trace(selected, red);
    trace(
      hovered.filter((e) => !selected.includes(e)),
      green,
    );
    if (!scene.children.length) return;
    renderer.getDrawingBufferSize(size);
    if (target.width !== size.x || target.height !== size.y)
      target.setSize(size.x, size.y);
    const width = 2.4 * renderer.getPixelRatio();
    uniforms.texel.value.set(width / size.x, width / size.y);
    uniforms.strong.value.set(color);
    renderer.getClearColor(clear);
    const alpha = renderer.getClearAlpha(),
      auto = renderer.autoClear,
      shadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    renderer.autoClear = false;
    renderer.render(quad, camera);
    renderer.autoClear = auto;
    renderer.shadowMap.needsUpdate = shadows;
  };
}
