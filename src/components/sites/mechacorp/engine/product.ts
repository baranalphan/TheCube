import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { asset, type DogLight, type ProductConfig } from "./config";

const KEY_LIGHT = /* glsl */ `
{
  IncidentLight productKey;
  productKey.direction = uProductKeyDir;
  productKey.color = uProductKeyColor;
  productKey.visible = true;
  RE_Direct( productKey, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float productRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
  reflectedLight.directSpecular += uProductRimColor * productRim;
}
#include <lights_fragment_end>
`;

type StandardLike = THREE.MeshStandardMaterial;

/** Seconds for the scan that builds a product up from the floor or takes it away. */
const SCAN_TIME = 0.75;

/**
 * Brushed-metal grain: fine streaks along one axis, as a roughness map and a faint bump.
 * Without it an orthographic camera sees each flat steel face as one flat colour.
 */
function brushedTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgb(110,110,110)";
  g.fillRect(0, 0, size, size);
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 2600; i++) {
    const y = rand() * size;
    const v = 90 + rand() * 60;
    g.strokeStyle = `rgba(${v},${v},${v},${0.1 + rand() * 0.22})`;
    g.lineWidth = 0.5 + rand() * 1.2;
    const x = rand() * size;
    const len = size * (0.3 + rand() * 0.9);
    g.beginPath();
    g.moveTo(x - len / 2, y);
    g.lineTo(x + len / 2, y);
    g.stroke();
    // Wrap so the tile repeats without a seam.
    g.beginPath();
    g.moveTo(x - len / 2 + (x < size / 2 ? size : -size), y);
    g.lineTo(x + len / 2 + (x < size / 2 ? size : -size), y);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Box-projected UVs for models exported without any, so surface maps have somewhere to go. */
function ensureUv(geo: THREE.BufferGeometry, metres: number) {
  if (geo.getAttribute("uv")) return;
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  if (!pos || !nor) return;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    const x = pos.getX(i) / metres;
    const y = pos.getY(i) / metres;
    const z = pos.getZ(i) / metres;
    // Grain runs along the table's length (X) on the top and the panels.
    if (ay >= ax && ay >= az) uv.set([x, z], i * 2);
    else if (ax >= az) uv.set([z, y], i * 2);
    else uv.set([x, y], i * 2);
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** Where the three dimension figures sit, in the product's own space. */
interface DimensionAnchors {
  length: THREE.Vector3;
  width: THREE.Vector3;
  height: THREE.Vector3;
}

/**
 * The showcased product. It stands still on the axes; the visitor can grab it and turn it,
 * and it keeps a little inertia when let go. In the close-up it draws architectural
 * dimension lines (extension lines, dimension line, 45° ticks) for length, width and height.
 */
export class Product {
  readonly group = new THREE.Group();
  private pivot = new THREE.Group();
  private materials: StandardLike[] = [];
  private finishIndex = 0;
  private finishBlend = 1;
  private fromColors = new Map<StandardLike, THREE.Color>();
  /** Model box in the group's space, before turning and reveal scale. */
  readonly localBounds = new THREE.Box3();
  /** World transform of localBounds. */
  readonly boundsMatrix = new THREE.Matrix4();
  readonly bounds = new THREE.Box3();
  private yaw = 0;
  private yawVelocity = 0;
  private grabbed = false;
  private dims: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;
  /** World-space cut: only what lies below the scan height is drawn. */
  private clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  private scanRing: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;
  /** 0..1 how much of the product the scan has built; `present` is where it is heading. */
  private scan = 0;
  present = false;
  private dimAnchors: DimensionAnchors | null = null;
  /** 0..1 how far the dimension lines have drawn on. */
  dimensions = 0;
  loaded = false;
  reveal = 0;

  constructor(
    private cfg: ProductConfig,
    private light: DogLight,
  ) {
    this.group.add(this.pivot);
    this.finishIndex = THREE.MathUtils.clamp(cfg.finish, 0, Math.max(cfg.finishes.length - 1, 0));
    this.yaw = THREE.MathUtils.degToRad(cfg.heading);
  }

  get config(): ProductConfig {
    return this.cfg;
  }

  /** Scene units per metre of the real object, from its known length. */
  get unitsPerMetre(): number {
    return this.cfg.length / this.cfg.realLength;
  }

  get finish(): number {
    return this.finishIndex;
  }

  get finishName(): string {
    return this.cfg.finishes[this.finishIndex]?.name ?? "";
  }

  get label(): string {
    const finish = this.finishName;
    return (finish ? `${this.cfg.name} · ${finish}` : this.cfg.name).toUpperCase();
  }

  async load(loader: GLTFLoader, onProgress: (ratio: number) => void): Promise<void> {
    const gltf = await loader.loadAsync(asset(this.cfg.model), (e) => {
      if (e.total) onProgress(e.loaded / e.total);
    });
    let model: THREE.Object3D = gltf.scene;
    onProgress(1);

    // Turn the longest horizontal side onto X, so length, width and height read the same way for every piece.
    const raw = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    if (raw.z > raw.x * 1.001) {
      const turn = new THREE.Group();
      turn.rotation.y = Math.PI / 2;
      turn.add(model);
      turn.updateMatrixWorld(true);
      model = turn;
    }
    // Centre on the axes, rest on the ground, and scale the longest side to `length`.
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    model.position.set(-centre.x, -box.min.y, -centre.z);
    this.pivot.add(model);
    this.pivot.scale.setScalar(this.cfg.length / Math.max(size.x, size.z, 1e-6));

    const seen = new Set<THREE.Material>();
    const grain = brushedTexture();
    // Model units per metre, so the grain has the same scale whatever the source units.
    const modelMetre = Math.max(size.x, size.z, 1e-6) / this.cfg.realLength;
    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      ensureUv(mesh.geometry, modelMetre);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const next = list.map((m) => {
        const std = this.standard(m);
        if (!seen.has(std)) {
          seen.add(std);
          if (!std.map) std.roughness = Math.max(std.roughness, this.cfg.roughness);
          // Untextured metal gets the procedural grain; textured pieces keep the designer's.
          if (!std.map && !std.roughnessMap && std.metalness > 0.5) {
            std.roughnessMap = grain;
            std.bumpMap = grain;
            std.bumpScale = 0.12;
            std.roughness = 0.42;
          }
          std.envMapIntensity = 0.5;
          std.clippingPlanes = [this.clip];
          std.clipShadows = true;
          this.addKeyLight(std);
          this.materials.push(std);
        }
        return std;
      });
      mesh.material = Array.isArray(mesh.material) ? next : next[0];
    });
    this.applyFinish(1);

    this.pivot.updateMatrixWorld(true);
    this.localBounds.setFromObject(this.pivot);
    this.buildDimensions();
    this.buildScanRing();
    this.loaded = true;
  }

  /** Lit materials are kept; anything else is converted so the scene lighting reaches it. */
  private standard(m: THREE.Material): StandardLike {
    if ((m as StandardLike).isMeshStandardMaterial) return m as StandardLike;
    const src = m as THREE.MeshBasicMaterial;
    const std = new THREE.MeshStandardMaterial({
      name: m.name,
      color: src.color ?? new THREE.Color("#cccccc"),
      map: src.map ?? null,
      transparent: m.transparent,
      opacity: m.opacity,
      side: m.side,
    });
    m.dispose();
    return std;
  }

  /** A view-space key and rim, so the steel reads against the dark field. */
  private addKeyLight(mat: StandardLike) {
    const l = this.light;
    const az = THREE.MathUtils.degToRad(l.keyAzimuth);
    const el = THREE.MathUtils.degToRad(l.keyElevation);
    const uniforms = {
      uProductKeyDir: { value: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)) },
      uProductKeyColor: { value: new THREE.Color(l.keyColor).multiplyScalar(l.key * 0.6) },
      uProductRimColor: { value: new THREE.Color(l.rimColor).multiplyScalar(l.rim * 0.6) },
    };
    const prev = mat.onBeforeCompile.bind(mat);
    mat.onBeforeCompile = (shader, renderer) => {
      prev(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uProductKeyDir;\nuniform vec3 uProductKeyColor;\nuniform vec3 uProductRimColor;",
        )
        .replace("#include <lights_fragment_end>", KEY_LIGHT);
    };
    mat.customProgramCacheKey = () => "mecha-product";
    mat.needsUpdate = true;
  }

  /**
   * Dimension lines on the two faces the isometric camera sees (front +Z, left −X) and a
   * height line at their shared corner, in the group's space so they turn with the product.
   */
  private buildDimensions() {
    const b = this.localBounds;
    const upm = this.unitsPerMetre;
    const off = 0.16;
    const over = 0.05;
    const tick = 0.03;
    const gap = 0.03;
    const y = 0.004;
    const top = (this.cfg.dimensions[2] / 100) * upm;
    const pts: number[] = [];
    const seg = (a: [number, number, number], c: [number, number, number]) => pts.push(...a, ...c);

    // Length, along X in front.
    const zl = b.max.z + off;
    seg([b.min.x, y, b.max.z + gap], [b.min.x, y, zl + over]);
    seg([b.max.x, y, b.max.z + gap], [b.max.x, y, zl + over]);
    // Width, along Z on the left.
    const xw = b.min.x - off;
    seg([b.min.x - gap, y, b.min.z], [xw - over, y, b.min.z]);
    seg([b.min.x - gap, y, b.max.z], [xw - over, y, b.max.z]);
    // Height, at the front-left corner.
    const hx = b.min.x - off * 0.72;
    const hz = b.max.z + off * 0.72;
    seg([b.min.x - gap * 0.7, top, b.max.z + gap * 0.7], [hx - over * 0.7, top, hz + over * 0.7]);

    // Dimension lines, overshooting their ticks slightly.
    seg([b.min.x - over, y, zl], [b.max.x + over, y, zl]);
    seg([xw, y, b.min.z - over], [xw, y, b.max.z + over]);
    seg([hx, 0, hz], [hx, top + over, hz]);

    // 45° ticks where each dimension line meets its extension lines.
    for (const x of [b.min.x, b.max.x]) seg([x - tick, y, zl + tick], [x + tick, y, zl - tick]);
    for (const z of [b.min.z, b.max.z]) seg([xw - tick, y, z - tick], [xw + tick, y, z + tick]);
    for (const v of [0, top]) seg([hx - tick * 0.7, v - tick, hz + tick * 0.7], [hx + tick * 0.7, v + tick, hz - tick * 0.7]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    this.dims = new THREE.LineSegments(geo, mat);
    this.dims.renderOrder = 60;
    this.dims.frustumCulled = false;
    this.group.add(this.dims);
    this.dimAnchors = {
      length: new THREE.Vector3((b.min.x + b.max.x) / 2, y, zl + 0.07),
      width: new THREE.Vector3(xw - 0.07, y, (b.min.z + b.max.z) / 2),
      height: new THREE.Vector3(hx - 0.08, top / 2, hz + 0.08),
    };
  }

  /** The footprint outline that rides the scan height while the product builds or clears. */
  private buildScanRing() {
    const b = this.localBounds;
    const pad = 0.02;
    const pts = [
      new THREE.Vector3(b.min.x - pad, 0, b.min.z - pad),
      new THREE.Vector3(b.max.x + pad, 0, b.min.z - pad),
      new THREE.Vector3(b.max.x + pad, 0, b.max.z + pad),
      new THREE.Vector3(b.min.x - pad, 0, b.max.z + pad),
    ];
    const mat = new THREE.LineBasicMaterial({ color: 0x22d36b, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    this.scanRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat);
    this.scanRing.renderOrder = 61;
    this.scanRing.frustumCulled = false;
    this.group.add(this.scanRing);
  }

  /** True while the scan is still building or clearing. */
  get scanning(): boolean {
    return this.scan > 0 && this.scan < 1;
  }

  /** Jumps straight to shown or hidden, for the first product at load. */
  setPresent(on: boolean, instant = false) {
    this.present = on;
    if (instant) this.scan = on ? 1 : 0;
  }

  /** World anchors for the dimension figures, or null before load. */
  dimensionAnchors(): DimensionAnchors | null {
    const a = this.dimAnchors;
    if (!a) return null;
    const m = this.group.matrixWorld;
    return { length: a.length.clone().applyMatrix4(m), width: a.width.clone().applyMatrix4(m), height: a.height.clone().applyMatrix4(m) };
  }

  setDimensionColor(color: THREE.Color) {
    this.dims?.material.color.copy(color);
  }

  /** Colours for the current finish; materials whose name is not a finish slot keep their own. */
  private finishColor(mat: StandardLike): THREE.Color | null {
    const colors = this.cfg.finishes[this.finishIndex]?.colors;
    const hex = colors?.[mat.name.toLowerCase()];
    return hex ? new THREE.Color(hex) : null;
  }

  private applyFinish(t: number) {
    for (const mat of this.materials) {
      const to = this.finishColor(mat);
      if (!to) continue;
      const from = this.fromColors.get(mat);
      if (from && t < 1) mat.color.copy(from).lerp(to, t);
      else mat.color.copy(to);
    }
  }

  setFinish(index: number) {
    if (index === this.finishIndex || !this.cfg.finishes[index]) return;
    this.fromColors.clear();
    for (const mat of this.materials) this.fromColors.set(mat, mat.color.clone());
    this.finishIndex = index;
    this.finishBlend = 0;
  }

  /** Grab: turning follows the pointer until release, then coasts to a stop. */
  grab() {
    this.grabbed = true;
    this.yawVelocity = 0;
  }

  turn(radians: number, dt: number) {
    this.yaw += radians;
    if (dt > 0) this.yawVelocity = THREE.MathUtils.lerp(this.yawVelocity, radians / dt, 0.5);
  }

  release() {
    this.grabbed = false;
    this.yawVelocity = THREE.MathUtils.clamp(this.yawVelocity, -6, 6);
  }

  /** World corners of the product's turned box: the HUD frame. */
  frameCorners(): THREE.Vector3[] {
    const b = this.localBounds;
    const out: THREE.Vector3[] = [];
    for (const x of [b.min.x, b.max.x]) {
      for (const y of [b.min.y, b.max.y]) {
        for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z).applyMatrix4(this.boundsMatrix));
      }
    }
    return out;
  }

  get centre(): THREE.Vector3 {
    return new THREE.Vector3(0, (this.localBounds.max.y * this.group.scale.x) / 2, 0);
  }

  /** Radius of the circle the footprint sweeps when turned, at least half the height. */
  get sweptRadius(): number {
    const b = this.localBounds;
    const r = Math.max(Math.hypot(b.min.x, b.min.z), Math.hypot(b.max.x, b.max.z), Math.hypot(b.min.x, b.max.z), Math.hypot(b.max.x, b.min.z));
    return Math.max(r, b.max.y / 2) * this.group.scale.x;
  }

  /** A hotspot's world position; hotspots are given in metres from the footprint centre. */
  hotspotWorld(position: [number, number, number]): THREE.Vector3 {
    const s = this.unitsPerMetre / this.pivot.scale.x;
    return this.pivot.localToWorld(new THREE.Vector3(position[0] * s, position[1] * s, position[2] * s));
  }

  setNeon(color: THREE.Color | null) {
    for (const mat of this.materials) mat.emissive.copy(color ?? new THREE.Color(0));
  }

  update(dt: number) {
    if (!this.loaded) return;
    if (this.finishBlend < 1) {
      this.finishBlend = Math.min(1, this.finishBlend + dt * 2.5);
      this.applyFinish(this.finishBlend);
    }
    if (!this.grabbed) {
      this.yaw += this.yawVelocity * dt;
      this.yawVelocity *= Math.exp(-dt * 3.2);
      if (Math.abs(this.yawVelocity) < 0.002) this.yawVelocity = 0;
    }
    this.group.rotation.y = this.yaw;
    const s = this.reveal;
    this.group.scale.setScalar(0.6 + 0.4 * s);
    this.scan = THREE.MathUtils.clamp(this.scan + (this.present ? dt : -dt) / SCAN_TIME, 0, 1);
    const built = this.present ? 1 - Math.pow(1 - this.scan, 3) : this.scan * this.scan * (3 - 2 * this.scan);
    const top = this.localBounds.max.y * this.group.scale.x;
    // A hair above the top when complete, so nothing is shaved off.
    this.clip.constant = built >= 1 ? top * 1.05 + 0.01 : built * top;
    this.group.visible = s > 0.001 && this.scan > 0.001;
    if (this.scanRing) {
      const live = this.scan > 0.001 && this.scan < 0.999;
      this.scanRing.visible = live;
      this.scanRing.position.y = this.localBounds.max.y * built;
      this.scanRing.material.opacity = live ? Math.sin(Math.PI * this.scan) * 0.95 : 0;
    }
    this.group.updateMatrixWorld(true);
    this.boundsMatrix.copy(this.group.matrixWorld);
    this.bounds.copy(this.localBounds).applyMatrix4(this.boundsMatrix);
    if (this.dims) {
      // Lines draw on in order: extension lines, dimension lines, then ticks.
      const count = this.dims.geometry.getAttribute("position").count;
      const d = THREE.MathUtils.clamp(this.dimensions, 0, 1);
      this.dims.geometry.setDrawRange(0, Math.ceil(count * d / 2) * 2);
      this.dims.material.opacity = Math.min(1, d * 1.6) * 0.9;
      this.dims.visible = d > 0.001;
    }
  }

  /** Ray test against the turned box rather than its world-aligned hull. */
  hit(ray: THREE.Ray): boolean {
    if (!this.loaded || !this.group.visible || !this.present) return false;
    const inv = new THREE.Matrix4().copy(this.boundsMatrix).invert();
    return ray.clone().applyMatrix4(inv).intersectsBox(this.localBounds);
  }
}
