import * as THREE from "three";
import { textFamily } from "./texts";

const TAG_PX = 512;

interface Marker {
  box: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
  tag: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  text: string;
}

export interface Detection {
  key: string;
  box: THREE.Box3;
  label: string;
  score: number;
  /** 0..1 visibility. */
  alpha: number;
  /** When set, `box` is in this frame's local space (a turning object's own box). */
  matrix?: THREE.Matrix4;
  /** World point for the tag; defaults to the box's (min.x, max.y, max.z) corner. */
  tagAt?: THREE.Vector3;
}

const NO_ROTATION = new THREE.Quaternion();

/**
 * Lidar detections: accent-green bounding boxes with a "LABEL 0.97" flag on their top edge.
 */
export class Detector {
  readonly group = new THREE.Group();
  private pool: Marker[] = [];
  private color = new THREE.Color("#22d36b");
  private ink = "#03140a";

  setNeon(neon: THREE.Color | null) {
    this.color.set(neon ?? "#22d36b");
    this.ink = neon ? "#000000" : "#03140a";
    for (const m of this.pool) {
      m.box.material.color.copy(this.color);
      m.text = "";
    }
  }

  private marker(i: number): Marker {
    let m = this.pool[i];
    if (!m) {
      const box = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
        new THREE.LineBasicMaterial({ color: this.color, transparent: true, depthTest: false, depthWrite: false }),
      );
      const canvas = document.createElement("canvas");
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      const tag = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
      );
      box.renderOrder = 40;
      tag.renderOrder = 41;
      this.group.add(box, tag);
      m = { box, tag, canvas, texture, text: "" };
      this.pool[i] = m;
    }
    return m;
  }

  private drawTag(m: Marker, label: string, score: number) {
    const text = `${label}   ${score.toFixed(2)}`;
    if (m.text === text) return;
    m.text = text;
    const ctx = m.canvas.getContext("2d")!;
    const fs = 0.04 * TAG_PX;
    ctx.font = `600 ${fs}px ${textFamily()}`;
    ctx.letterSpacing = `${fs * 0.08}px`;
    const w = Math.ceil(ctx.measureText(text).width + fs * 1.1);
    const h = Math.ceil(fs * 1.75);
    m.canvas.width = w;
    m.canvas.height = h;
    ctx.fillStyle = `#${this.color.getHexString()}`;
    ctx.fillRect(0, 0, w, h);
    ctx.font = `600 ${fs}px ${textFamily()}`;
    ctx.letterSpacing = `${fs * 0.08}px`;
    ctx.fillStyle = this.ink;
    ctx.textBaseline = "middle";
    ctx.fillText(text, fs * 0.55, h / 2 + fs * 0.06);
    // A resized canvas needs a fresh GPU texture.
    m.texture.dispose();
    m.texture = new THREE.CanvasTexture(m.canvas);
    m.texture.colorSpace = THREE.SRGBColorSpace;
    m.texture.anisotropy = 8;
    m.tag.material.map = m.texture;
    m.tag.material.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(w / TAG_PX, h / TAG_PX);
    geo.translate(w / TAG_PX / 2, h / TAG_PX / 2, 0);
    m.tag.geometry.dispose();
    m.tag.geometry = geo;
  }

  update(detections: Detection[]) {
    let i = 0;
    for (const d of detections) {
      if (d.alpha <= 0.001) continue;
      const m = this.marker(i++);
      const size = d.box.getSize(new THREE.Vector3());
      const centre = d.box.getCenter(new THREE.Vector3());
      m.box.visible = m.tag.visible = true;
      const scale = new THREE.Vector3(Math.max(size.x, 0.01), Math.max(size.y, 0.01), Math.max(size.z, 0.01));
      if (d.matrix) {
        m.box.matrixAutoUpdate = false;
        m.box.matrix.copy(d.matrix).multiply(new THREE.Matrix4().compose(centre, NO_ROTATION, scale));
        m.box.matrixWorldNeedsUpdate = true;
      } else {
        m.box.matrixAutoUpdate = true;
        m.box.position.copy(centre);
        m.box.scale.copy(scale);
      }
      m.box.material.opacity = d.alpha;
      this.drawTag(m, d.label, d.score);
      if (d.tagAt) m.tag.position.copy(d.tagAt);
      else m.tag.position.set(d.box.min.x, d.box.max.y, d.box.max.z);
      m.tag.material.opacity = d.alpha;
    }
    for (; i < this.pool.length; i++) this.pool[i].box.visible = this.pool[i].tag.visible = false;
  }
}
