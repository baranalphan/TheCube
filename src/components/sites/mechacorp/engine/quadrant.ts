import * as THREE from "three";
import { AssetCache, scanLabel, type Template } from "./assets";
import { QUADRANT_SIGNS, type QuadrantConfig, type SceneConfig } from "./config";
import { createQuadrantUniforms, patchMaterial, type FloorUniforms, type QuadrantUniforms } from "./materials";

/** One travelling copy of a prop or scatter scan. */
export interface PropInstance {
  holder: THREE.Object3D;
  baseX: number;
  z: number;
  copy: number;
  size: number;
  label: string;
  confidence: number;
  detectedAt: number;
  /** Scatter dressing (pebbles, shells): never tagged by the lidar. */
  scatter: boolean;
  /** Bounding box of the normalised template, scaled by size (local, before rotation). */
  half: THREE.Vector3;
}

const WRAP_RANGE = 16.5;
const VISIBLE_RADIUS = 13;

function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * One of the four floor tiles around the dog. Grid tiles are dark section floors;
 * terrain tiles carry a scanned ground texture, props, scatter and decals that ride
 * a conveyor along +X so the dog appears to walk through them.
 */
export class Quadrant {
  readonly root = new THREE.Group();
  readonly uniforms: QuadrantUniforms;
  readonly sign: [number, number];
  readonly clipPlanes: THREE.Plane[];
  readonly instances: PropInstance[] = [];
  private ground: THREE.Mesh | null = null;
  private groundMaterial: THREE.MeshStandardMaterial | null = null;
  private decalMeshes: { mesh: THREE.Mesh; x0: number }[] = [];
  private materialCache = new Map<string, THREE.Material>();
  private step = 4.8;
  private copies = 4;
  private tiling = 1;
  config: QuadrantConfig | null = null;
  setId = "";

  constructor(
    readonly index: number,
    private scene: SceneConfig,
    private assets: AssetCache,
    private floor: FloorUniforms,
  ) {
    this.sign = QUADRANT_SIGNS[index];
    this.uniforms = createQuadrantUniforms(this.sign);
    this.uniforms.uEdgeColor.value.set(scene.intro.edgeColor);
    const [sx, sz] = this.sign;
    // three.js keeps the side where dot(n, p) + c >= 0, i.e. inside this quadrant.
    this.clipPlanes = [new THREE.Plane(new THREE.Vector3(sx, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, sz), 0)];
  }

  get isGrid() {
    return this.index === 0 || this.index === 2;
  }

  private planeGeometry() {
    const size = this.scene.layout.quadrantSize;
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    geo.translate((this.sign[0] * size) / 2, 0, (this.sign[1] * size) / 2);
    return geo;
  }

  buildGrid() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1, metalness: 0, emissive: 0x000000 });
    patchMaterial(mat, this.uniforms, { floor: this.floor });
    const mesh = new THREE.Mesh(this.planeGeometry(), mat);
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this.ground = mesh;
  }

  /** Resolves when every texture and scan of the quadrant is ready. */
  async load(setId: string, config: QuadrantConfig, onAsset: () => void): Promise<void> {
    const models = new Set<string>();
    for (const p of config.props) models.add(p.model);
    for (const s of config.scatter) models.add(s.model);
    const jobs: Promise<unknown>[] = [this.assets.ground(config.ground.source).then(onAsset)];
    for (const m of models) jobs.push(this.assets.template(m).then(onAsset, onAsset));
    for (const d of config.decals) {
      jobs.push(this.assets.decal(d.texture, true).then(onAsset, onAsset));
    }
    await Promise.all(jobs);
    this.clear();
    this.setId = setId;
    this.config = config;
    await this.build(config);
  }

  static countAssets(config: QuadrantConfig) {
    const models = new Set<string>();
    for (const p of config.props) models.add(p.model);
    for (const s of config.scatter) models.add(s.model);
    return 1 + models.size + config.decals.length;
  }

  private clear() {
    for (const child of [...this.root.children]) this.root.remove(child);
    this.instances.length = 0;
    this.decalMeshes = [];
    this.groundMaterial?.dispose();
    this.ground?.geometry.dispose();
    this.ground = null;
    for (const m of this.materialCache.values()) m.dispose();
    this.materialCache.clear();
  }

  private material(source: THREE.Material): THREE.Material {
    let m = this.materialCache.get(source.uuid);
    if (!m) {
      m = source.clone();
      m.side = THREE.DoubleSide;
      m.clippingPlanes = this.clipPlanes;
      m.shadowSide = THREE.FrontSide;
      patchMaterial(m, this.uniforms, { caps: true });
      this.materialCache.set(source.uuid, m);
    }
    return m;
  }

  private stamp(template: Template): THREE.Object3D {
    const copy = template.object.clone(true);
    copy.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map((mm) => this.material(mm))
        : this.material(mesh.material);
    });
    return copy;
  }

  private async build(config: QuadrantConfig) {
    const size = this.scene.layout.quadrantSize;
    const tex = await this.assets.ground(config.ground.source);
    const g = config.ground;
    this.tiling = g.tiling;
    for (const t of [tex.map, tex.normal, tex.rough]) t.repeat.set(g.tiling, g.tiling);
    const tint = new THREE.Color(g.tint).multiplyScalar(g.brightness);
    this.groundMaterial = new THREE.MeshStandardMaterial({
      map: tex.map,
      normalMap: tex.normal,
      roughnessMap: tex.rough,
      roughness: g.roughness,
      metalness: 0,
      color: tint,
      envMapIntensity: 0.4 + g.reflections,
    });
    patchMaterial(this.groundMaterial, this.uniforms);
    const ground = new THREE.Mesh(this.planeGeometry(), this.groundMaterial);
    ground.receiveShadow = true;
    this.root.add(ground);
    this.ground = ground;

    this.step = Math.max(config.period ?? THREE.MathUtils.clamp(size / Math.max(g.tiling, 1), 5.4, 6.8), 1);
    this.copies = Math.ceil(WRAP_RANGE / this.step);
    const scale = this.scene.propScale;

    for (const prop of config.props) {
      const template = await this.assets.template(prop.model).catch(() => null);
      if (!template) continue;
      const s = prop.size * scale.all * (scale.models[prop.model.split("#")[0]] ?? 1);
      for (let k = 0; k < this.copies; k++) {
        const holder = this.stamp(template);
        holder.rotation.y = THREE.MathUtils.degToRad(prop.rotation);
        holder.scale.setScalar(s);
        this.root.add(holder);
        this.instances.push({
          holder,
          baseX: prop.position[0],
          z: prop.position[2],
          copy: k,
          size: s,
          label: scanLabel(prop.model),
          confidence: 0.84 + 0.15 * hash(prop.position[0] * 13.1 + prop.position[2] * 7.7),
          detectedAt: -100,
          scatter: false,
          half: template.size.clone().multiplyScalar(s / 2),
        });
      }
    }

    for (const scatter of config.scatter) {
      const template = await this.assets.template(scatter.model).catch(() => null);
      if (!template) continue;
      const mult = scale.all * (scale.models[scatter.model.split("#")[0]] ?? 1);
      for (let k = 0; k < this.copies; k++) {
        const layout = scatter.layouts[k % scatter.layouts.length] ?? [];
        for (let i = 0; i + 3 < layout.length; i += 4) {
          const s = layout[i + 3] * mult;
          const holder = this.stamp(template);
          holder.rotation.y = THREE.MathUtils.degToRad(layout[i + 2]);
          holder.scale.setScalar(s);
          this.root.add(holder);
          this.instances.push({
            holder,
            baseX: layout[i],
            z: layout[i + 1],
            copy: k,
            size: s,
            label: scanLabel(scatter.model),
            confidence: 0.8 + 0.18 * hash(layout[i] * 31.7 + layout[i + 1] * 3.1),
            detectedAt: -100,
            scatter: true,
            half: template.size.clone().multiplyScalar(s / 2),
          });
        }
      }
    }

    for (const decal of config.decals) {
      const map = await this.assets.decal(decal.texture, true).catch(() => null);
      if (!map) continue;
      const mat = new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        opacity: decal.opacity ?? 1,
        color: new THREE.Color(decal.color ?? "#ffffff"),
        roughness: 0.85,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        clippingPlanes: this.clipPlanes,
      });
      patchMaterial(mat, this.uniforms);
      const geo = new THREE.PlaneGeometry(decal.size[0], decal.size[1]);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.y = THREE.MathUtils.degToRad(decal.rotation);
      mesh.position.set(decal.position[0], 0.004, decal.position[1]);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      this.root.add(mesh);
      this.decalMeshes.push({ mesh, x0: decal.position[0] });
    }
  }

  /** Moves the conveyor: ground texture offset, wrapped prop copies and decals. */
  setTravel(travel: number, reveal: number) {
    if (this.isGrid || !this.config) return;
    const size = this.scene.layout.quadrantSize;
    const [sx] = this.sign;
    if (this.groundMaterial?.map) {
      const off = -(travel / size) * this.tiling;
      for (const t of [this.groundMaterial.map, this.groundMaterial.normalMap, this.groundMaterial.roughnessMap]) t?.offset.set(off, 0);
    }
    const lo = sx > 0 ? 0 : -WRAP_RANGE;
    const span = this.copies * this.step;
    for (const inst of this.instances) {
      const x = lo + THREE.MathUtils.euclideanModulo(inst.baseX - lo + travel + inst.copy * this.step, span);
      const r = Math.hypot(x, inst.z);
      const grow = THREE.MathUtils.clamp((reveal - r + 0.4) / 0.9, 0, 1);
      const e = grow * grow * (3 - 2 * grow);
      const visible = r < VISIBLE_RADIUS && e > 0.001;
      inst.holder.visible = visible;
      if (!visible) continue;
      inst.holder.position.set(x, 0, inst.z);
      inst.holder.scale.setScalar(inst.size * e);
    }
    for (const d of this.decalMeshes) {
      const x = lo + THREE.MathUtils.euclideanModulo(d.x0 - lo + travel, size);
      d.mesh.position.x = x;
    }
  }

  setReveal(radius: number) {
    this.uniforms.uReveal.value = radius;
  }

  dispose() {
    this.clear();
  }
}
