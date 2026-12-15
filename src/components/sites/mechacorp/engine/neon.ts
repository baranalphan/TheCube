import * as THREE from "three";

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform vec3 uNeon;
uniform float uTime;
uniform float uMix;
varying vec2 vUv;

float luma(vec2 uv) {
  return dot(texture2D(tColor, uv).rgb, vec3(0.299, 0.587, 0.114));
}

float depthAt(vec2 uv) {
  return texture2D(tDepth, uv).x;
}

vec2 barrel(vec2 uv, float k) {
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  return 0.5 + c * (1.0 + k * r2) / (1.0 + k * 0.25);
}

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 uv = barrel(vUv, 0.14 * uMix);
  vec2 px = 1.0 / uResolution;
  // Depth silhouettes.
  float d00 = depthAt(uv + px * vec2(-1.0, -1.0));
  float d10 = depthAt(uv + px * vec2(1.0, -1.0));
  float d01 = depthAt(uv + px * vec2(-1.0, 1.0));
  float d11 = depthAt(uv + px * vec2(1.0, 1.0));
  float dEdge = smoothstep(0.00012, 0.0004, abs(d00 - d11) + abs(d10 - d01));
  // Luminance edges and contour lines from the smoothed image.
  float l = luma(uv);
  float lx = luma(uv + px * vec2(1.5, 0.0)) - luma(uv - px * vec2(1.5, 0.0));
  float ly = luma(uv + px * vec2(0.0, 1.5)) - luma(uv - px * vec2(0.0, 1.5));
  float grad = length(vec2(lx, ly));
  float lEdge = smoothstep(0.18, 0.4, grad);
  float ls = 0.0;
  for (int i = -2; i <= 2; i++) {
    for (int j = -2; j <= 2; j++) ls += luma(uv + px * vec2(float(i), float(j)) * 2.5);
  }
  ls /= 25.0;
  float band = ls * 9.0;
  float fw = max(fwidth(band), 1e-4);
  float toLine = 0.5 - abs(fract(band) - 0.5);
  float contour = (1.0 - smoothstep(0.0, fw * 1.2, toLine)) * step(0.03, ls) * 0.8;
  vec3 src = texture2D(tColor, uv).rgb;
  float lit = smoothstep(0.25, 0.6, src.r - src.b);
  float line = clamp(max(max(dEdge, lEdge), max(contour, lit)), 0.0, 1.0);
  vec3 col = uNeon * line * 1.35 + uNeon * 0.05 * l;
  // CRT scanlines, flicker and vignette.
  float scan = 0.78 + 0.22 * sin(vUv.y * uResolution.y * 3.14159 * 0.5);
  col *= scan * (0.97 + 0.03 * sin(uTime * 50.0));
  vec2 c = vUv - 0.5;
  col *= 1.0 - dot(c, c) * 1.2;
  float mask = 1.0 - smoothstep(-0.004, 0.0, roundedBox(uv - 0.5, vec2(0.5), 0.06));
  vec3 normal = texture2D(tColor, vUv).rgb;
  vec3 neon = col * mask + uNeon * 0.012 * mask;
  gl_FragColor = vec4(mix(normal, neon, uMix), 1.0);
}
`;

/** Neon mode: the world re-drawn as green line work on a curved CRT glass. */
export class NeonPass {
  readonly target: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly uniforms = {
    tColor: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uNeon: { value: new THREE.Color("#5cff95") },
    uTime: { value: 0 },
    uMix: { value: 0 },
  };

  constructor() {
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      depthTexture: new THREE.DepthTexture(1, 1),
      samples: 0,
    });
    this.target.texture.colorSpace = THREE.SRGBColorSpace;
    this.uniforms.tColor.value = this.target.texture;
    this.uniforms.tDepth.value = this.target.depthTexture;
    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false }),
    );
    this.scene.add(quad);
  }

  setSize(w: number, h: number) {
    this.target.setSize(w, h);
    this.uniforms.uResolution.value.set(w, h);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, time: number) {
    this.uniforms.uTime.value = time;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.target.dispose();
  }
}
