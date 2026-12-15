import * as THREE from "three";
import type { CameraConfig, TiltConfig } from "./config";

const DEG = Math.PI / 180;

/** Ortho height grows on tall viewports so the scene keeps its width. */
export function aspectScale(aspect: number) {
  return Math.max(1, 0.66 / Math.max(aspect, 0.25));
}

interface Drag {
  id: number;
  sx: number;
  sy: number;
  y: number;
  az: number;
}

/**
 * Orthographic isometric rig: pointer tilt with damping, drag-to-orbit and a spring
 * that can focus the view on a headline for a few seconds.
 */
export class CameraRig {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  aspect = 1;
  private pointer = new THREE.Vector2();
  private current = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private drag = new THREE.Vector2();
  private dragging: Drag | null = null;
  // focus spring state: [dAzimuth, dElevation, tx, ty, tz, logZoom, weight]
  private focusPos = [0, 0, 0, 0, 0, 0, 0];
  private focusVel = [0, 0, 0, 0, 0, 0, 0];
  private focusGoal: number[] | null = null;
  private focusLeft = 0;
  private focusSpeed = 9;
  private returnSpeed = 4.2;
  focusKey: string | null = null;
  /** Return false to keep a press for something else (turning the product) instead of orbiting. */
  dragFilter: (() => boolean) | null = null;
  private zoom = 1;
  dragDistance = 0;
  /** Visitor zoom on top of any focus zoom, with a screen-space pan that keeps the point under the cursor still. */
  private userZoom = 1;
  private userZoomGoal = 1;
  private userPan = new THREE.Vector2();
  private userPanGoal = new THREE.Vector2();
  /** Active touches, for pinch. */
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number } | null = null;
  /** Called when a two-finger pinch starts, so other gestures on the first finger can stop. */
  onGesture: (() => void) | null = null;
  static readonly MAX_USER_ZOOM = 5;

  constructor(
    private dom: HTMLElement,
    private cfg: CameraConfig,
    private tilt: TiltConfig,
  ) {
    dom.dataset.draggable = String(tilt.drag);
    dom.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    this.place(0, 0, 0);
    this.updateProjection();
  }

  get isDragging() {
    return !!this.dragging;
  }

  get narrowWeight() {
    return 1 - THREE.MathUtils.smoothstep(this.aspect, 0.66, 0.9);
  }

  private hoverTilt(out: THREE.Vector3) {
    const t = this.tilt;
    if (!t.enabled) return out.set(0, 0, 0);
    const damp = 1 - 0.75 * THREE.MathUtils.clamp(this.focusPos[6], 0, 1);
    return out.set(-this.pointer.x * t.azimuth, this.pointer.y * t.elevation, this.pointer.x * t.pan).multiplyScalar(damp);
  }

  private onDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touches.size === 2) {
        // Second finger: a pinch replaces the orbit.
        this.cancelDrag();
        this.pinch = { dist: this.touchSpread() };
        this.onGesture?.();
        return;
      }
      if (this.touches.size > 2) return;
    }
    if (e.button !== 0 || !this.tilt.drag) return;
    if (this.dragFilter && !this.dragFilter()) return;
    const t = this.hoverTilt(new THREE.Vector3());
    this.drag.x += t.x;
    this.drag.y += t.y;
    this.dragging = { id: e.pointerId, sx: e.clientX, sy: e.clientY, y: e.clientY, az: this.drag.x };
    this.dragDistance = 0;
    this.dom.dataset.dragging = "true";
  };

  private onMove = (e: PointerEvent) => {
    const t = this.touches.get(e.pointerId);
    if (t) {
      t.x = e.clientX;
      t.y = e.clientY;
      if (this.pinch && this.touches.size === 2) {
        const dist = this.touchSpread();
        if (this.pinch.dist > 0 && dist > 0) {
          const [a, b] = [...this.touches.values()];
          const rect = this.dom.getBoundingClientRect();
          const mx = (((a.x + b.x) / 2 - rect.left) / rect.width) * 2 - 1;
          const my = -(((a.y + b.y) / 2 - rect.top) / rect.height) * 2 + 1;
          this.zoomAt(dist / this.pinch.dist, mx, my, true);
        }
        this.pinch.dist = dist;
        return;
      }
    }
    const d = this.dragging;
    if (!d || e.pointerId !== d.id) return;
    // A release we never heard (outside the window, a lost capture) must not leave the orbit live.
    if (e.pointerType === "mouse" && e.buttons === 0) return this.onUp(e);
    this.dragDistance = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
    if (this.focusGoal && this.dragDistance > 4) this.releaseFocus();
    const speed = this.tilt.dragSpeed;
    const el = this.cfg.elevation;
    this.drag.x = d.az - (e.clientX - d.sx) * speed;
    this.drag.y = THREE.MathUtils.clamp(this.drag.y + (e.clientY - d.y) * speed, 6 - el, 60 - el);
    d.y = e.clientY;
  };

  private onUp = (e: PointerEvent) => {
    if (this.touches.delete(e.pointerId) && this.touches.size < 2) this.pinch = null;
    if (!this.dragging || e.pointerId !== this.dragging.id) return;
    this.cancelDrag();
  };

  private touchSpread(): number {
    const [a, b] = [...this.touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private cancelDrag() {
    if (!this.dragging) return;
    this.dragging = null;
    delete this.dom.dataset.dragging;
    const t = this.hoverTilt(new THREE.Vector3());
    this.drag.x -= t.x;
    this.drag.y -= t.y;
  }

  /**
   * Zooms by `factor` about a screen point in NDC, so what is under it stays under it.
   * `immediate` skips the easing (pinch already follows the fingers).
   */
  zoomAt(factor: number, ndcX: number, ndcY: number, immediate = false) {
    const z0 = this.userZoomGoal;
    const z1 = THREE.MathUtils.clamp(z0 * factor, 1, CameraRig.MAX_USER_ZOOM);
    if (z1 === z0) return;
    const halfH = this.halfHeight() / Math.exp(this.focusPos[5]);
    const halfW = halfH * this.aspect;
    // The cursor sits at (ndc * half / zoom) from the centre; keep that world point fixed.
    const k = 1 / z0 - 1 / z1;
    this.userPanGoal.x += ndcX * halfW * k;
    this.userPanGoal.y += ndcY * halfH * k;
    // Zooming back out walks the view home: never more pan than the zoom leaves room for.
    const room = 1 - 1 / z1;
    this.userPanGoal.x = THREE.MathUtils.clamp(this.userPanGoal.x, -halfW * room, halfW * room);
    this.userPanGoal.y = THREE.MathUtils.clamp(this.userPanGoal.y, -halfH * room, halfH * room);
    this.userZoomGoal = z1;
    if (immediate) {
      this.userZoom = z1;
      this.userPan.copy(this.userPanGoal);
    }
  }

  /** Back to the composed framing, eased. */
  resetZoom() {
    this.userZoomGoal = 1;
    this.userPanGoal.set(0, 0);
  }

  get zoomed(): boolean {
    return this.userZoomGoal > 1.001;
  }

  private halfHeight() {
    const cfg = this.cfg;
    return cfg.distance * Math.tan((cfg.fov * DEG) / 2) * aspectScale(this.aspect);
  }

  setPointer(x: number, y: number) {
    this.pointer.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
  }

  setAspect(aspect: number) {
    this.aspect = aspect;
    this.updateProjection();
  }

  /** Swings the view square onto a world-space panel and zooms so it fills `fill` of the frame. */
  /** 0..1: how far the view has settled into the current focus. */
  get focusWeight() {
    return THREE.MathUtils.clamp(this.focusPos[6], 0, 1);
  }

  /**
   * Springs the view onto a subject. `offset` places the subject off centre, as fractions of the
   * half frame (positive x pushes it left, positive y pushes it up); `speed` sets the spring rate.
   */
  focusOn(
    key: string,
    centre: THREE.Vector3,
    normal: THREE.Vector3,
    width: number,
    height: number,
    hold: number,
    fill: number,
    options: { speed?: number; returnSpeed?: number; offset?: [number, number] } = {},
  ) {
    const cfg = this.cfg;
    const az = Math.atan2(normal.x, normal.z) / DEG;
    const el = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(normal.y, -1, 1)) / DEG, 6, 60);
    const k = aspectScale(this.aspect);
    const frameH = 2 * cfg.distance * Math.tan((cfg.fov * DEG) / 2) * k;
    const zoom = THREE.MathUtils.clamp(Math.min((fill * frameH * this.aspect) / width, (fill * frameH) / height), 1, 4 * k);
    const dAz = THREE.MathUtils.euclideanModulo(az - cfg.azimuth - this.drag.x + 180, 360) - 180;
    const [tx, ty, tz] = cfg.target;
    const aim = centre.clone();
    if (options.offset) {
      const a = az * DEG;
      const halfH = frameH / 2 / zoom;
      aim.addScaledVector(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), options.offset[0] * halfH * this.aspect);
      aim.y -= (options.offset[1] * halfH) / Math.cos(el * DEG);
    }
    this.focusSpeed = options.speed ?? this.tilt.focusSpeed;
    this.returnSpeed = options.returnSpeed ?? 4.2;
    this.focusGoal = [dAz, el - cfg.elevation - this.drag.y, aim.x - tx, aim.y - ty, aim.z - tz, Math.log(zoom), 1];
    this.focusKey = key;
    this.focusLeft = hold;
    this.resetZoom();
  }

  releaseFocus() {
    this.focusGoal = null;
    this.focusKey = null;
    this.resetZoom();
  }

  update(dt: number) {
    this.updateFocus(dt);
    const ease = 1 - Math.exp(-dt * 12);
    this.userZoom += (this.userZoomGoal - this.userZoom) * ease;
    this.userPan.lerp(this.userPanGoal, ease);
    const tilt = this.hoverTilt(new THREE.Vector3());
    this.goal.set(this.drag.x, this.drag.y, tilt.z);
    if (!this.dragging) {
      this.goal.x += tilt.x;
      this.goal.y += tilt.y;
    }
    const k = 1 - Math.exp(-dt * (this.dragging ? 14 : this.tilt.damping));
    this.current.lerp(this.goal, k);
    this.place(this.current.x, this.current.y, this.current.z);
  }

  private updateFocus(dt: number) {
    const pos = this.focusPos;
    const vel = this.focusVel;
    if (this.focusGoal && pos[6] > 0.97) {
      this.focusLeft -= dt;
      if (this.focusLeft <= 0) this.releaseFocus();
    }
    const goal = this.focusGoal ?? [0, 0, 0, 0, 0, 0, 0];
    const w = this.focusGoal ? this.focusSpeed : this.returnSpeed;
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < pos.length; i++) {
        vel[i] += (w * w * (goal[i] - pos[i]) - 2 * w * vel[i]) * h;
        pos[i] += vel[i] * h;
      }
    }
    const z = Math.exp(pos[5]) * this.userZoom;
    if (Math.abs(z - this.zoom) > 1e-5) {
      this.zoom = z;
      this.updateProjection();
    }
  }

  private place(dAz: number, dEl: number, pan: number) {
    const cfg = this.cfg;
    const f = this.focusPos;
    const a = (cfg.azimuth + (cfg.rotation ?? 0) + dAz + f[0]) * DEG;
    const e = THREE.MathUtils.clamp(cfg.elevation + dEl + f[1], 1, 89.5) * DEG;
    const target = new THREE.Vector3(cfg.target[0] + f[2], cfg.target[1] + f[3], cfg.target[2] + f[4]);
    const right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    target.addScaledVector(right, pan);
    const dir = new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    const up = new THREE.Vector3().crossVectors(dir, right);
    target.addScaledVector(right, this.userPan.x).addScaledVector(up, this.userPan.y);
    this.camera.up.copy(up);
    this.camera.position.copy(target).addScaledVector(dir, 150);
    this.camera.lookAt(target);
  }

  updateProjection() {
    const h = this.halfHeight();
    const c = this.camera;
    c.top = h;
    c.bottom = -h;
    c.left = -h * this.aspect;
    c.right = h * this.aspect;
    c.zoom = this.zoom;
    c.updateProjectionMatrix();
  }

  dispose() {
    this.dom.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
  }
}
