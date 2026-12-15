import * as THREE from "three";
import type { GridConfig, LidarConfig } from "./config";

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uFade;
uniform float uReveal;
uniform float uPixelRatio;
uniform float uWidth;
uniform vec2 uMarkerSize;
uniform vec3 uMarkerColor;
uniform float uMarkerOn;
uniform float uPulse;
uniform float uPulseAlpha;
uniform float uPulseWidth;
uniform float uSpacing;
uniform float uDotSize;
uniform vec3 uPulseColor;
uniform float uCells;
uniform float uCell;
uniform vec3 uCellColor;
uniform vec3 uRulerColor;
uniform vec2 uPin;
uniform float uPinAlpha;
uniform float uRuler;
uniform float uRulerExtent;
uniform float uUnit;
varying vec3 vWorld;

float hair(float dist, float fwv, float w) {
  return 1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, dist / max(fwv, 1e-5));
}

// Ruler graduations crossing an axis: 10 cm, 50 cm and 1 m ticks out to uRulerExtent.
float graduation(float along, float across, float fa, float w) {
  if (abs(along) > uRulerExtent) return 0.0;
  float t = 0.0;
  float tail = 1.0 - smoothstep(uRulerExtent * 0.7, uRulerExtent, abs(along));
  float s = uUnit * 0.1;
  float d = abs(fract(along / s + 0.5) - 0.5) * s;
  t = max(t, hair(d, fa, w) * step(across, 0.022) * smoothstep(4.0, 9.0, s / fa) * 0.75);
  s = uUnit * 0.5;
  d = abs(fract(along / s + 0.5) - 0.5) * s;
  t = max(t, hair(d, fa, w) * step(across, 0.042));
  s = uUnit;
  d = abs(fract(along / s + 0.5) - 0.5) * s;
  t = max(t, hair(d, fa, w * 1.5) * step(across, 0.075));
  return t * tail;
}

float bar(vec2 q, vec2 halfSize) {
  vec2 d = abs(q) - halfSize;
  float sd = max(d.x, d.y);
  return 1.0 - smoothstep(-0.5, 0.5, sd / max(fwidth(sd), 1e-5));
}

void main() {
  vec2 p = vWorld.xz;
  vec2 fw = max(fwidth(p), vec2(1e-5));
  vec2 d = abs(p) / fw;
  float w = uWidth * uPixelRatio;
  float axes = 1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, min(d.x, d.y));
  float r = length(p);
  axes *= (1.0 - smoothstep(uFade * 0.55, uFade, r)) * uOpacity;
  axes *= 1.0 - smoothstep(uReveal - 0.6, uReveal, r);

  vec2 hs = uMarkerSize * 0.5;
  float m = max(bar(p, hs), bar(p, hs.yx)) * step(max(abs(p.x), abs(p.y)), uReveal * 0.5) * uMarkerOn;

  // Lidar pulse: a band of dots behind an expanding front.
  float band = clamp((uPulse - r) / uPulseWidth, 0.0, 1.0);
  float inBand = step(0.0, uPulse - r) * (1.0 - band);
  vec2 cell = fract(p / uSpacing) - 0.5;
  float dotR = 0.5 * uDotSize;
  float dotMask = 1.0 - smoothstep(dotR - 0.08, dotR, length(cell) * 1.0);
  float front = 1.0 - smoothstep(0.0, 0.025, abs(uPulse - r));
  float pulse = (dotMask * inBand * (0.35 + 0.65 * (1.0 - band)) + front * 0.8) * uPulseAlpha;

  // Neon mode: the floor grid continues over every tile as glowing line work.
  vec2 g = abs(fract(p / uCell - 0.5) - 0.5) * uCell / fw;
  float cells = (1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, min(g.x, g.y))) * uCells;
  cells *= 1.0 - smoothstep(uReveal - 0.6, uReveal, r);

  // Pinned point: an accent square with dashed leaders back to both axes.
  vec2 q = p - uPin;
  float dashZ = step(0.5, fract(p.y / 0.07)) * hair(abs(q.x), fw.x, w)
    * step(min(0.0, uPin.y), p.y) * step(p.y, max(0.0, uPin.y));
  float dashX = step(0.5, fract(p.x / 0.07)) * hair(abs(q.y), fw.y, w)
    * step(min(0.0, uPin.x), p.x) * step(p.x, max(0.0, uPin.x));
  float pin = max(bar(q, vec2(0.02)), max(dashZ, dashX) * 0.85) * uPinAlpha;

  // Rulers: both ground axes graduated from the origin, with the pinned point's readings marked.
  float spineX = hair(abs(p.y), fw.y, w) * (1.0 - smoothstep(uRulerExtent * 0.7, uRulerExtent, abs(p.x)));
  float spineZ = hair(abs(p.x), fw.x, w) * (1.0 - smoothstep(uRulerExtent * 0.7, uRulerExtent, abs(p.y)));
  float spine = max(spineX, spineZ) * 0.6;
  float ruler = max(max(graduation(p.x, abs(p.y), fw.x, w), graduation(p.y, abs(p.x), fw.y, w)), spine) * uRuler;
  float readX = hair(abs(p.x - uPin.x), fw.x, w * 2.0) * step(abs(p.y), 0.11);
  float readZ = hair(abs(p.y - uPin.y), fw.y, w * 2.0) * step(abs(p.x), 0.11);
  pin = max(pin, max(readX, readZ) * uPinAlpha);

  vec3 col = uColor * axes;
  float a = axes;
  col = mix(col, uCellColor, cells);
  a = max(a, cells);
  col = mix(col, uPulseColor, clamp(pulse, 0.0, 1.0));
  a = max(a, pulse);
  col = mix(col, uMarkerColor, m);
  a = max(a, m);
  col = mix(col, uRulerColor, ruler);
  a = max(a, ruler);
  col = mix(col, uMarkerColor, pin);
  a = max(a, pin);
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

/**
 * Ground overlay drawn after the floors: the two seam axes, the accent marker
 * where the quadrants meet and the lidar pulse sweeping out from the dog.
 */
export class GroundOverlay {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    uColor: { value: new THREE.Color() },
    uOpacity: { value: 0.3 },
    uFade: { value: 7 },
    uReveal: { value: 0 },
    uPixelRatio: { value: 1 },
    uWidth: { value: 1.1 },
    uMarkerSize: { value: new THREE.Vector2(0.15, 0.15) },
    uMarkerColor: { value: new THREE.Color() },
    uMarkerOn: { value: 1 },
    uPulse: { value: -1 },
    uPulseAlpha: { value: 0 },
    uPulseWidth: { value: 0.35 },
    uSpacing: { value: 0.055 },
    uDotSize: { value: 0.8 },
    uPulseColor: { value: new THREE.Color() },
    uCells: { value: 0 },
    uCell: { value: 0.891 },
    uCellColor: { value: new THREE.Color("#5cff95") },
    uRulerColor: { value: new THREE.Color("#ffffff") },
    uPin: { value: new THREE.Vector2() },
    uPinAlpha: { value: 0 },
    uRuler: { value: 0 },
    uRulerExtent: { value: 0 },
    uUnit: { value: 1 },
  };

  constructor(grid: GridConfig, lidar: LidarConfig) {
    const geo = new THREE.PlaneGeometry(40, 40);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = 0.004;
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    const u = this.uniforms;
    u.uColor.value.set(grid.color).multiplyScalar(Math.min(grid.emission, 3));
    u.uOpacity.value = grid.opacity;
    u.uFade.value = grid.fade;
    u.uWidth.value = grid.width;
    u.uMarkerSize.value.set(grid.marker.length, grid.marker.width);
    u.uMarkerColor.value.set(grid.marker.color).multiplyScalar(grid.marker.emission);
    // The origin square can be switched off; its colour still marks the pinned point.
    u.uMarkerOn.value = grid.marker.visible ? 1 : 0;
    u.uPulseWidth.value = lidar.width;
    u.uSpacing.value = lidar.spacing;
    u.uDotSize.value = lidar.dotSize;
    u.uPulseColor.value.set(lidar.color).multiplyScalar(1.4);
  }
}
