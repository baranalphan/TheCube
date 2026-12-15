import * as THREE from "three";
import type { TextConfig } from "./config";

let family: string | null = null;

/** Canvas font family: the Red Hat Mono face next/font registers under `--font-red-hat-mono`. */
export function textFamily(): string {
  if (!family) {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--font-red-hat-mono").trim();
    family = v ? `${v}, ui-monospace, monospace` : "ui-monospace, monospace";
  }
  return family;
}
const PX_PER_UNIT = 640;
const CAP = 0.7;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uWipe;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float wipe = 1.0 - smoothstep(uWipe - 0.04, uWipe, vUv.x);
  float a = t.a * uOpacity * wipe;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * t.rgb, a);
  #include <colorspace_fragment>
}
`;

function easeOut(t: number) {
  return 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3);
}

/** A headline drawn into a canvas and laid on a plane in the scene. */
export class TextPanel {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private canvas = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  private base = new THREE.Vector3();
  width = 1;
  height = 1;
  private glow = false;

  constructor(readonly cfg: TextConfig) {
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.texture },
        uColor: { value: new THREE.Color(cfg.color) },
        uOpacity: { value: 0 },
        uWipe: { value: 0 },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.mesh.userData.text = this;
    this.mesh.rotation.set(
      THREE.MathUtils.degToRad(cfg.rotation[0]),
      THREE.MathUtils.degToRad(cfg.rotation[1]),
      THREE.MathUtils.degToRad(cfg.rotation[2]),
      "XYZ",
    );
    this.draw();
  }

  /** Redraws the canvas; glow adds the neon bloom used in neon mode. */
  draw(glow = this.glow) {
    this.glow = glow;
    const cfg = this.cfg;
    const em = cfg.size * PX_PER_UNIT;
    const idx = cfg.size * cfg.indexScale * PX_PER_UNIT;
    const lh = cfg.lineHeight * em;
    const lines = cfg.text.split("\n");
    const ctx = this.canvas.getContext("2d")!;
    const font = `${cfg.weight} ${em}px ${textFamily()}`;
    const idxFont = `${cfg.weight} ${idx}px ${textFamily()}`;
    ctx.font = font;
    ctx.letterSpacing = `${cfg.tracking * em}px`;
    let textW = 0;
    for (const line of lines) textW = Math.max(textW, ctx.measureText(line).width);
    const pad = Math.ceil(em * 0.18);
    const idxGap = idx * 0.9;
    const capTop = pad + idx * CAP + idxGap;
    const lastBaseline = capTop + CAP * em + (lines.length - 1) * lh;
    const w = Math.ceil(textW + pad * 2);
    const h = Math.ceil(lastBaseline + em * 0.28 + pad);
    this.canvas.width = w;
    this.canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "alphabetic";
    if (glow) {
      ctx.shadowColor = "rgba(43,255,122,0.85)";
      ctx.shadowBlur = em * 0.08;
    }
    ctx.font = idxFont;
    ctx.letterSpacing = "0px";
    ctx.fillText(cfg.index, pad, pad + idx * CAP);
    ctx.font = font;
    ctx.letterSpacing = `${cfg.tracking * em}px`;
    lines.forEach((line, i) => ctx.fillText(line, pad, capTop + CAP * em + i * lh));
    // A resized canvas needs a fresh GPU texture.
    this.texture.dispose();
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.mesh.material.uniforms.uMap.value = this.texture;

    this.width = w / PX_PER_UNIT;
    this.height = h / PX_PER_UNIT;
    const geo = new THREE.PlaneGeometry(this.width, this.height);
    // Anchor: "bottom" puts the last baseline on the position, "top" the first cap line.
    const anchorY = cfg.anchor === "top" ? capTop : lastBaseline;
    geo.translate(this.width / 2 - pad / PX_PER_UNIT, this.height / 2 - (h - anchorY) / PX_PER_UNIT, 0);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
  }

  setColor(color: THREE.Color) {
    this.mesh.material.uniforms.uColor.value.copy(color);
  }

  private duck = 0;

  /**
   * Positions the panel; `narrow` blends in the portrait offsets, `ducked` fades it out while
   * another headline has the camera's focus. `t` is seconds since the copy started.
   */
  update(t: number, narrow: number, ducked = false, dt = 0) {
    this.duck += ((ducked ? 1 : 0) - this.duck) * (1 - Math.exp(-dt * 8));
    const cfg = this.cfg;
    const intro = cfg.intro;
    const p = (t - intro.delay) / intro.duration;
    const e = easeOut(p);
    const u = this.mesh.material.uniforms;
    const off = cfg.narrow?.offset ?? [0, 0, 0];
    this.base.set(cfg.position[0] + off[0] * narrow, cfg.position[1] + off[1] * narrow, cfg.position[2] + off[2] * narrow);
    const scale = THREE.MathUtils.lerp(1, cfg.narrow?.scale ?? 1, narrow);
    this.mesh.scale.setScalar(scale);
    this.mesh.position.copy(this.base);
    if (intro.style === "wipe") {
      u.uWipe.value = e * 1.05;
      u.uOpacity.value = p > 0 ? 1 : 0;
    } else if (intro.style === "rise") {
      u.uWipe.value = 2;
      u.uOpacity.value = e;
      this.mesh.position.y += intro.offset[1] * (1 - e);
    } else {
      u.uWipe.value = 2;
      u.uOpacity.value = e;
    }
    u.uOpacity.value *= 1 - this.duck;
  }

  /** World centre and facing of the panel, for camera focus. */
  frame(): { centre: THREE.Vector3; normal: THREE.Vector3 } {
    this.mesh.updateMatrixWorld();
    const box = new THREE.Box3().setFromObject(this.mesh);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(this.mesh.quaternion);
    return { centre: box.getCenter(new THREE.Vector3()), normal };
  }

  dispose() {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
