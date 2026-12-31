import * as T from "three";
// Contact shading from the depth buffer, for perspective and plan cameras.
const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const common = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D depth;
  uniform mat4 inverseProjection;
  vec3 viewAt(vec2 uv) {
    vec4 p = inverseProjection * vec4(vec3(uv, texture2D(depth, uv).x) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }`;
const occlusionShader = /* glsl */ `
  ${common}
  uniform mat4 projection;
  uniform vec2 texel;
  const float RADIUS = 0.34;
  const int SAMPLES = 20;
  vec3 slope(vec2 o, vec3 p) {
    float z = texture2D(depth, vUv).x;
    float a = abs(2.0 * texture2D(depth, vUv - o).x - texture2D(depth, vUv - 2.0 * o).x - z);
    float b = abs(2.0 * texture2D(depth, vUv + o).x - texture2D(depth, vUv + 2.0 * o).x - z);
    return a < b ? p - viewAt(vUv - o) : viewAt(vUv + o) - p;
  }
  // A 4 x 4 pattern, removed exactly by the 4 x 4 blur below.
  float pattern(vec2 p) {
    vec2 q = mod(floor(p), 4.0);
    return fract((q.x * 4.0 + q.y) * 0.4375 + q.y * 0.0625);
  }
  void main() {
    if (texture2D(depth, vUv).x >= 1.0) { gl_FragColor = vec4(1.0); return; }
    vec3 p = viewAt(vUv);
    // Depth is affine across a plane. The side that extrapolates to this pixel
    // lies on the same surface, which keeps corners clean.
    vec3 n = normalize(cross(slope(vec2(texel.x, 0.0), p), slope(vec2(0.0, texel.y), p)));
    vec3 side = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0)));
    vec3 up = cross(n, side);
    float turn = pattern(gl_FragCoord.xy) * 6.2831853, blocked = 0.0;
    for (int i = 0; i < SAMPLES; i++) {
      float t = (float(i) + 0.5) / float(SAMPLES), a = float(i) * 2.3999632 + turn;
      float z = sqrt(1.0 - t);
      vec3 dir = (side * cos(a) + up * sin(a)) * sqrt(t) + n * z;
      float reach = RADIUS * mix(0.08, 1.0, fract(float(i) * 0.618034 + turn));
      vec3 q = p + n * 0.006 + dir * reach;
      vec4 c = projection * vec4(q, 1.0);
      vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
      float behind = viewAt(uv).z - q.z;
      blocked += step(0.004, behind) * smoothstep(RADIUS * 2.0, RADIUS * 0.4, behind);
    }
    gl_FragColor = vec4(vec3(1.0 - blocked / float(SAMPLES)), 1.0);
  }`;
const composeShader = /* glsl */ `
  ${common}
  uniform sampler2D color;
  uniform sampler2D occlusion;
  uniform vec2 texel;
  float closest(vec2 o, float z) {
    float a = z - viewAt(vUv - o).z, b = viewAt(vUv + o).z - z;
    return abs(a) < abs(b) ? a : b;
  }
  void main() {
    float z = viewAt(vUv).z, sum = 0.0, weight = 0.0, plain = 0.0;
    float gx = closest(vec2(texel.x, 0.0), z), gy = closest(vec2(0.0, texel.y), z);
    for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) {
      vec2 o = vec2(x, y) - 1.5, uv = vUv + o * texel;
      // Compare with the extended surface, not with a constant distance.
      float off = abs(viewAt(uv).z - z - dot(o, vec2(gx, gy)));
      float w = exp(-off * 60.0 / max(0.4, -z)), v = texture2D(occlusion, uv).r;
      sum += v * w; weight += w; plain += v / 16.0;
    }
    float ao = pow(weight > 0.4 ? sum / weight : plain, 1.15);
    vec4 c = texture2D(color, vUv);
    // Bright emitters stay clean. Bounced light keeps corners warm.
    float lit = smoothstep(1.2, 2.4, max(c.r, max(c.g, c.b)));
    vec3 tint = mix(vec3(ao), vec3(1.0), 0.12 * vec3(1.0, 0.8, 0.6));
    gl_FragColor = vec4(c.rgb * mix(tint, vec3(1.0), lit), 1.0);
    // The backdrop is a plain UI color, not a lit surface.
    if (texture2D(depth, vUv).x < 1.0) {
      #include <tonemapping_fragment>
    }
    #include <colorspace_fragment>
  }`;
export function shading(renderer: T.WebGLRenderer) {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    depthTexture: depth,
  });
  const half = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const uniforms = {
    depth: { value: depth },
    color: { value: target.texture },
    occlusion: { value: half.texture },
    projection: { value: new T.Matrix4() },
    inverseProjection: { value: new T.Matrix4() },
    texel: { value: new T.Vector2() },
  };
  const pass = (fragmentShader: string, toneMapped: boolean) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      toneMapped,
      depthTest: false,
      depthWrite: false,
    });
  const occlude = pass(occlusionShader, false),
    compose = pass(composeShader, true);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), occlude);
  quad.frustumCulled = false;
  const camera = new T.Camera(),
    size = new T.Vector2();
  return {
    render(scene: T.Scene, eye: T.Camera) {
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) {
        target.setSize(size.x, size.y);
        half.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
        uniforms.texel.value.set(1 / half.width, 1 / half.height);
      }
      renderer.setRenderTarget(target);
      renderer.render(scene, eye);
      uniforms.projection.value.copy(eye.projectionMatrix);
      uniforms.inverseProjection.value.copy(eye.projectionMatrixInverse);
      quad.material = occlude;
      renderer.setRenderTarget(half);
      renderer.render(quad, camera);
      quad.material = compose;
      renderer.setRenderTarget(null);
      renderer.render(quad, camera);
    },
    dispose() {
      target.dispose();
      half.dispose();
      depth.dispose();
      occlude.dispose();
      compose.dispose();
      quad.geometry.dispose();
    },
  };
}
// Software renderers are used by CI and machines without a usable GPU.
export function accelerated(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext(),
    info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
  return !/swiftshader|llvmpipe|software|basic render/i.test(name);
}
