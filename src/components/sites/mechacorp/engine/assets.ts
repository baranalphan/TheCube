import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { asset } from "./config";

export interface Template {
  /** Mesh hierarchy normalised to a max dimension of 1, base on y = 0, centred in x/z. */
  object: THREE.Object3D;
  /** Normalised extents (x, y, z). */
  size: THREE.Vector3;
}

export interface GroundTextures {
  map: THREE.Texture;
  normal: THREE.Texture;
  rough: THREE.Texture;
}

/** Loads and caches GLB scans and terrain textures, reporting byte-agnostic progress. */
export class AssetCache {
  readonly gltf = new GLTFLoader();
  private textureLoader = new THREE.TextureLoader();
  private files = new Map<string, Promise<THREE.Object3D>>();
  private templates = new Map<string, Promise<Template>>();
  private grounds = new Map<string, Promise<GroundTextures>>();
  private decals = new Map<string, Promise<THREE.Texture>>();

  constructor(private anisotropy: number) {
    // Product models are Draco-compressed (scripts/product/convert_fbx.py); the decoder loads on first use.
    const draco = new DRACOLoader();
    draco.setDecoderPath(asset("/draco/"));
    this.gltf.setDRACOLoader(draco);
  }

  private file(url: string): Promise<THREE.Object3D> {
    let p = this.files.get(url);
    if (!p) {
      p = this.gltf.loadAsync(asset(url)).then((g) => g.scene);
      this.files.set(url, p);
    }
    return p;
  }

  /** `model` may carry a `#vN` suffix that selects one variant node of a multi-variant scan. */
  template(model: string): Promise<Template> {
    let p = this.templates.get(model);
    if (!p) {
      const [url, variant] = model.split("#");
      p = this.file(url).then((scene) => {
        const node =
          (variant && scene.children.find((c) => c.name === variant)) ||
          scene.children.find((c) => c.name === "v0") ||
          scene;
        const src = node === scene ? scene : node;
        const clone = src.clone(true);
        const wrapper = new THREE.Group();
        wrapper.add(clone);
        if (src !== scene) {
          clone.position.copy(src.position);
          clone.quaternion.copy(src.quaternion);
          clone.scale.copy(src.scale);
        }
        wrapper.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(wrapper);
        const dims = box.getSize(new THREE.Vector3());
        const max = Math.max(dims.x, dims.y, dims.z, 1e-6);
        const holder = new THREE.Group();
        holder.add(wrapper);
        wrapper.scale.setScalar(1 / max);
        const c = box.getCenter(new THREE.Vector3());
        wrapper.position.set(-c.x / max, -box.min.y / max, -c.z / max);
        wrapper.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const std = m as THREE.MeshStandardMaterial;
            if (std.map) std.map.anisotropy = this.anisotropy;
          }
        });
        return { object: holder, size: dims.divideScalar(max) };
      });
      this.templates.set(model, p);
    }
    return p;
  }

  private texture(url: string, color: boolean): Promise<THREE.Texture> {
    return this.textureLoader.loadAsync(asset(url)).then((t) => {
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = this.anisotropy;
      return t;
    });
  }

  ground(source: string): Promise<GroundTextures> {
    let p = this.grounds.get(source);
    if (!p) {
      const base = `/terrain/textures/${source}`;
      p = Promise.all([
        this.texture(`${base}/diffuse.jpg`, true),
        this.texture(`${base}/normal.jpg`, false),
        this.texture(`${base}/rough.jpg`, false),
      ]).then(([map, normal, rough]) => ({ map, normal, rough }));
      this.grounds.set(source, p);
    }
    return p;
  }

  decal(url: string, color: boolean): Promise<THREE.Texture> {
    let p = this.decals.get(url);
    if (!p) {
      p = this.texture(url, color).then((t) => {
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        return t;
      });
      this.decals.set(url, p);
    }
    return p;
  }
}

/** Human label for a scan, e.g. "/sets/plant-scans/models/spindle.glb#v2" → "SPINDLE". */
export function scanLabel(model: string): string {
  const file = model.split("#")[0].split("/").pop() ?? "object";
  return file
    .replace(/\.glb$/, "")
    .replace(/^jp-/, "")
    .replace(/-/g, " ")
    .toUpperCase();
}
