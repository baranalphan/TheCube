import * as THREE from "three";

/** Uniforms shared by every material of one quadrant (reveal radius, seam side, palette). */
export interface QuadrantUniforms {
  uReveal: { value: number };
  uEdgeColor: { value: THREE.Color };
  uEdgeStrength: { value: number };
  uSign: { value: THREE.Vector2 };
  uCapColor: { value: THREE.Color };
  uCapInk: { value: THREE.Color };
  uRimColor: { value: THREE.Color };
}

export function createQuadrantUniforms(sign: [number, number]): QuadrantUniforms {
  return {
    uReveal: { value: 0 },
    uEdgeColor: { value: new THREE.Color("#22d36b") },
    uEdgeStrength: { value: 1.8 },
    uSign: { value: new THREE.Vector2(sign[0], sign[1]) },
    uCapColor: { value: new THREE.Color("#0f7a3a") },
    uCapInk: { value: new THREE.Color("#0a4a24") },
    uRimColor: { value: new THREE.Color("#22d36b") },
  };
}

export interface FloorUniforms {
  uFloor: { value: THREE.Color };
  uLine: { value: THREE.Color };
  uCell: { value: number };
  uLineWidth: { value: number };
  uFloorGlow: { value: number };
}

const REVEAL_VERTEX_DECL = /* glsl */ `
varying vec3 vRevealWorld;
`;

const REVEAL_VERTEX = /* glsl */ `
vRevealWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const REVEAL_FRAGMENT_DECL = /* glsl */ `
varying vec3 vRevealWorld;
uniform float uReveal;
uniform vec3 uEdgeColor;
uniform float uEdgeStrength;
uniform vec2 uSign;
uniform vec3 uCapColor;
uniform vec3 uCapInk;
uniform vec3 uRimColor;
`;

const FLOOR_FRAGMENT_DECL = /* glsl */ `
uniform vec3 uFloor;
uniform vec3 uLine;
uniform float uCell;
uniform float uLineWidth;
uniform float uFloorGlow;
float floorLine(vec2 p) {
  vec2 fw = max(fwidth(p), vec2(1e-5));
  vec2 g = abs(fract(p / uCell - 0.5) - 0.5) * uCell;
  vec2 d = g / fw;
  float px = min(d.x, d.y);
  return 1.0 - smoothstep(uLineWidth * 0.5 - 0.5, uLineWidth * 0.5 + 0.5, px);
}
`;

interface PatchOptions {
  /** Draw the dark "section" grid floor instead of the material's own colour. */
  floor?: FloorUniforms;
  /** Props: back faces read as green section caps, cut edges get a rim. */
  caps?: boolean;
}

/**
 * Patches a standard material so it only draws inside the quadrant's reveal radius,
 * glows at the reveal front and, for props, shows section caps where the seam cuts them.
 */
export function patchMaterial(material: THREE.Material, uniforms: QuadrantUniforms, opts: PatchOptions = {}) {
  const key = `mecha-${opts.floor ? "floor" : opts.caps ? "caps" : "ground"}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, opts.floor ?? {});
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${REVEAL_VERTEX_DECL}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${REVEAL_VERTEX}`);
    let frag = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>\n${REVEAL_FRAGMENT_DECL}${opts.floor ? FLOOR_FRAGMENT_DECL : ""}`,
    );
    frag = frag.replace(
      "#include <clipping_planes_fragment>",
      `#include <clipping_planes_fragment>
      float rvDist = length(vRevealWorld.xz);
      if (rvDist > uReveal) discard;`,
    );
    if (opts.floor) {
      frag = frag.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        diffuseColor.rgb = uFloor * 0.35;`,
      );
      frag = frag.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec2 hatchCell = fract(vRevealWorld.xz / (uCell * 0.1)) - 0.5;
        float hatchDot = 1.0 - smoothstep(0.12, 0.2, length(hatchCell));
        totalEmissiveRadiance += uFloor * uFloorGlow * (1.0 + 0.18 * hatchDot) + uLine * floorLine(vRevealWorld.xz);`,
      );
    }
    const edge = `
      float rvEdge = smoothstep(uReveal - 0.9, uReveal, rvDist) * step(uReveal, 60.0);
      gl_FragColor.rgb += uEdgeColor * rvEdge * uEdgeStrength;`;
    const caps = opts.caps
      ? `
      float seamDist = min(uSign.x * vRevealWorld.x, uSign.y * vRevealWorld.z);
      if (!gl_FrontFacing) {
        vec2 hp = vRevealWorld.xz * 40.0;
        float hatch = step(0.82, fract(hp.x + hp.y)) + step(0.82, fract(hp.x - hp.y));
        gl_FragColor = vec4(mix(uCapColor, uCapInk, clamp(hatch, 0.0, 1.0) * 0.6), 1.0);
      }
      float rim = 1.0 - smoothstep(0.0, 0.014, seamDist);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor * 1.6, rim);`
      : "";
    frag = frag.replace("#include <dithering_fragment>", `#include <dithering_fragment>${edge}${caps}`);
    shader.fragmentShader = frag;
  };
  material.customProgramCacheKey = () => key;
  material.needsUpdate = true;
}
