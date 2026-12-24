import { ASSETS } from "../site";
import { PERSON, PERSON_HEIGHT } from "./person";
import { SolidRenderer, turn, type ModelData, type SolidPiece, type Turn } from "./solid";
import { cornerRoles, type Piece, type Stage } from "./stage";
import { clamp, type Point } from "./util";

type View3dState = "closed" | "loading" | "open" | "failed";

/** A finger or the mouse on the piece. */
interface Finger {
  x: number;
  y: number;
  t: number;
}

/** Time in which the solid piece covers the drawing (.co-solid in cube.css), ms. */
const COVER = 420;
const SVG = "http://www.w3.org/2000/svg";
/** Radians per pixel dragged. */
const YAW_SPEED = 0.0075;
const TILT_SPEED = 0.005;

/**
 * The piece as solid steel at its true size: turn, zoom, measurements, a person for scale.
 * It draws only while something moves, once more in fine quality when it comes to rest, and
 * then nothing runs.
 */
export class View3d {
  readonly canvas = document.createElement("canvas");
  readonly dims = document.createElementNS(SVG, "svg");
  open = false;
  private wanted = false;
  private renderer: SolidRenderer | null = null;
  private models: Record<string, ModelData> | null = null;
  private withPerson = false;
  /** Where the piece is: turned, tilted, zoomed, with its middle at (x, y) and turning speed vy. */
  private pose = { yaw: 0, tilt: 0, z: 1, x: 0, y: 0, vy: 0 };
  /** Where it is going; a missing value is left alone. */
  private aim: Partial<Record<"yaw" | "tilt" | "z" | "x" | "y", number>> = {};
  private aiming = false;
  private aimRate = 0;
  /** The middle of the piece in its studio render, px, and the height of that camera, radians. */
  private middle: Point = [0, 0];
  private eyeTilt = 0;
  private readonly fingers = new Map<number, Finger>();
  private readonly listeners = new AbortController();
  private frame = 0;
  private lastFrame = 0;
  /** What follows once the piece stands: the turn after opening, or the fine picture. */
  private timer = 0;
  /** Lowered while a slow machine is turning the piece. */
  private quality = 1;
  private pace = 0;

  constructor(
    private readonly stage: Stage,
    private readonly button: HTMLElement,
    private readonly onState: (state: View3dState) => void,
  ) {
    this.canvas.className = "co-solid";
    this.dims.setAttribute("class", "co-dims");
    // A lost context takes the uploaded models with it; the next opening starts afresh.
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.renderer = null;
      this.close();
    });
    this.listen();
  }

  dispose() {
    this.close();
    this.listeners.abort();
  }

  set person(on: boolean) {
    this.withPerson = on;
    if (!this.open) return;
    this.fit();
    this.wake();
  }

  async show() {
    const o = this.stage.current;
    if (!o || this.wanted) return;
    this.wanted = true;
    this.onState("loading");
    const still = () => this.wanted && this.stage.current === o;
    try {
      const solid = await this.load(o);
      if (!still()) return;
      this.start(o, solid);
    } catch (error) {
      if (!still()) return;
      console.error(error);
      this.wanted = false;
      this.onState("failed");
    }
  }

  close() {
    if (!this.wanted) return;
    this.wanted = false;
    this.open = false;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.timer);
    this.frame = 0;
    this.fingers.clear();
    this.onState("closed");
    const o = this.stage.current;
    if (o) this.stage.prism.draw(o.cage);
  }

  /** The page changed size: keep the turn, find the new place. */
  refit() {
    const o = this.stage.current;
    if (!this.open || !o) return;
    this.fit();
    this.wake();
  }

  private async load(o: Piece): Promise<SolidPiece> {
    if (!this.models) {
      const response = await fetch(`${ASSETS}/models.json`);
      if (!response.ok) throw new Error(`Models failed to load (${response.status})`);
      this.models = (await response.json()) as Record<string, ModelData>;
    }
    this.renderer ??= new SolidRenderer(this.canvas);
    if (!this.renderer.get(o.id)) {
      const shadow = new Image();
      shadow.src = `${ASSETS}/shadow/${o.id}.webp`;
      await shadow.decode();
      this.renderer.add(o, this.models[o.id], shadow);
    }
    const solid = this.renderer.get(o.id);
    if (!solid) throw new Error(`No model for ${o.id}`);
    return solid;
  }

  /** Opens in the pose of the photo and turns to show the other side, so it is clear that it can be turned. */
  private start(o: Piece, solid: SolidPiece) {
    const { still } = this.stage;
    const [x, y] = turn(o, solid, 0, 0).to(solid.c);
    this.middle = [x, y];
    this.pose = { yaw: 0, tilt: 0, z: 1, x: o.left + x * o.k, y: o.top + y * o.k, vy: 0 };
    const E = solid.eye;
    this.eyeTilt = Math.atan2(E[2] - solid.c[2], Math.hypot(E[0], E[1]));
    this.open = true;
    this.onState("open");
    this.stage.prism.bright = false;
    const facing = Math.atan2(E[0], -E[1]);
    const nudged = turn(o, solid, 0.01, 0).eye;
    const direction = Math.sign(Math.atan2(nudged[0], -nudged[1]) - facing);
    this.aim = {
      yaw: still ? 0 : (-Math.sign(facing) * 0.62 - facing) * direction,
      tilt: clamp(this.eyeTilt + 0.08, 0.2, 0.62) - this.eyeTilt,
    };
    this.aimRate = 3;
    this.fit();
    if (still) {
      this.wake();
      return;
    }
    // Stands still until the drawing below is gone, so the two never part.
    this.paint(false);
    this.timer = window.setTimeout(() => this.wake(), COVER);
  }

  private get solid(): SolidPiece | undefined {
    const o = this.stage.current;
    return o && this.renderer?.get(o.id);
  }

  // ---- size and place

  /** How large the piece may stand so that it stays in the picture at every turn. */
  private fit() {
    const o = this.stage.current;
    const { solid, middle: c } = this;
    if (!o || !solid) return;
    const { W, H, room } = this.stage;
    const small = W < 760;
    const [x, y, z] = o.hi;
    const tilt = this.aim.tilt ?? this.pose.tilt;
    let left = 0;
    let up = 0;
    let down = 0;
    for (let i = 0; i < 12; i++) {
      const t = turn(o, solid, (i * Math.PI) / 6, tilt);
      for (const [px, py] of [[-x, -y], [x, -y], [x, y], [-x, y]]) {
        for (const h of [0, z]) {
          const q = t.to([px, py, h]);
          left = Math.max(left, Math.abs(q[0] - c[0]));
          up = Math.max(up, c[1] - q[1]);
          down = Math.max(down, q[1] - c[1]);
        }
      }
    }
    let right = left;
    if (this.withPerson) {
      const p = this.standing(o, solid, tilt);
      right = p.x - c[0] + 0.34 * p.scale;
      up = Math.max(up, c[1] - p.y + 1.86 * p.scale);
      down = Math.max(down, p.y - c[1]);
    }
    const top = small ? 104 : 96;
    const bottom = small ? 300 : 158;
    const side = small ? 52 : 96;
    const zoom = Math.min((room - side * 2) / ((left + right) * o.k), (H - top - bottom) / ((up + down) * o.k), 1.5);
    const k = o.k * zoom;
    this.aim.z = zoom;
    this.aim.x = W / 2 + ((left - right) / 2) * k;
    this.aim.y = top + (H - top - bottom - (up + down) * k) / 2 + up * k;
    this.aiming = true;
  }

  /** The person stands to the right of the piece, clear of it at every turn. Scale: render px per metre there. */
  private standing(o: Piece, solid: SolidPiece, tilt: number) {
    const t = turn(o, solid, 0, tilt);
    const away = Math.hypot(o.hi[0], o.hi[1]) + 0.48;
    const foot = [t.r[0] * away, t.r[1] * away];
    const feet = t.to([...foot, 0]);
    const head = t.to([...foot, PERSON_HEIGHT]);
    return { x: feet[0], y: feet[1], scale: Math.hypot(head[0] - feet[0], head[1] - feet[1]) / PERSON_HEIGHT };
  }

  private zoom(factor: number) {
    this.aim.z = clamp(((this.aiming && this.aim.z) || this.pose.z) * factor, 0.25, 4);
    this.aiming = true;
    this.wake();
  }

  // ---- movement

  private wake() {
    clearTimeout(this.timer);
    if (this.frame || !this.open) return;
    this.lastFrame = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (t: number) => {
    const { pose, aim, lastFrame } = this;
    const dt = lastFrame ? Math.min(0.05, (t - lastFrame) / 1000) : 0.016;
    if (lastFrame) {
      this.pace = this.pace * 0.9 + (t - lastFrame) * 0.1;
      if (this.pace > 34) this.quality = 0.75;
      else if (this.pace < 20) this.quality = 1;
    }
    this.lastFrame = t;
    let moving = false;
    if (this.aiming) {
      const step = this.stage.still ? 1 : 1 - Math.exp(-dt * (this.aimRate || 7));
      let far = 0;
      for (const key of ["z", "x", "y", "yaw", "tilt"] as const) {
        const goal = aim[key];
        if (goal === undefined) continue;
        const d = goal - pose[key];
        pose[key] += d * step;
        far = Math.max(far, Math.abs(d) * (key === "x" || key === "y" ? 0.01 : 1));
      }
      if (far < 0.002) {
        this.aiming = false;
        this.aimRate = 0;
        delete aim.yaw;
        delete aim.tilt;
      } else moving = true;
    }
    if (!this.fingers.size) {
      if (Math.abs(pose.vy) > 0.02) {
        pose.yaw += pose.vy * dt;
        pose.vy *= Math.exp(-dt * 3.2);
        moving = true;
      } else pose.vy = 0;
    }
    this.paint(false);
    if (moving || this.fingers.size) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    this.frame = 0;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (this.open && !this.frame) this.paint(true);
    }, 90);
  };

  private paint(fine: boolean) {
    const o = this.stage.current;
    const { solid, pose, middle } = this;
    if (!o || !solid || !this.renderer) return;
    const { W, H } = this.stage;
    const t = turn(o, solid, pose.yaw, pose.tilt);
    const k = o.k * pose.z;
    const left = pose.x - middle[0] * k;
    const top = pose.y - middle[1] * k;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.draw(o, t, left, top, k, W, H, fine ? dpr : Math.min(dpr, 1.5) * this.quality, fine ? 48 : 12);
    const at = (p: number[]): Point => {
      const q = t.to(p);
      return [left + q[0] * k, top + q[1] * k];
    };
    const e = 0.012;
    const [x0, y0] = o.lo;
    const [x1, y1, z1] = o.hi;
    const foot = [[x0 - e, y0 - e], [x1 + e, y0 - e], [x1 + e, y1 + e], [x0 - e, y1 + e]];
    this.stage.prism.draw([0, z1 + e].flatMap((z) => cornerRoles(o).map((i) => at([...foot[i], z]))));
    this.measure(o, solid, t, at, foot, [left, top, k]);
  }

  /** Measurements along the two sides nearest to the eye and up the outer edge, and the person. */
  private measure(o: Piece, solid: SolidPiece, t: Turn, at: (p: number[]) => Point, foot: number[][], [left, top, k]: number[]) {
    const { W } = this.stage;
    const [x0, y0] = o.lo;
    const [x1, y1] = o.hi;
    const [width, depth, height] = o.dim.split(" × ");
    const middle = at(solid.c);
    let lines = "";
    let extensions = "";
    let labels = "";
    let person = "";
    const line = (a: Point, b: Point, p: Point, q: Point, mm: string) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      extensions += `M${p}L${a}M${q}L${b}`;
      if (l < 24) return;
      lines += `M${a}L${b}`;
      for (const c of [a, b]) lines += `M${c[0] - 5},${c[1] + 5}L${c[0] + 5},${c[1] - 5}`;
      let nx = -(b[1] - a[1]) / l;
      let ny = (b[0] - a[0]) / l;
      const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (nx * (c[0] - middle[0]) + ny * (c[1] - middle[1]) < 0) {
        nx = -nx;
        ny = -ny;
      }
      const x = clamp(c[0] + nx * (22 + 30 * Math.abs(nx)), 34, W - 34);
      labels += `<text x="${x.toFixed(1)}" y="${(c[1] + ny * 22).toFixed(1)}">${mm} mm</text>`;
    };
    const off = 0.09 + 0.03 * Math.max(x1, y1);
    const back = at([0, y1, 0])[1] > at([0, y0, 0])[1];
    const right = at([x1, 0, 0])[1] > at([x0, 0, 0])[1];
    const Y = back ? y1 : y0;
    const X = right ? x1 : x0;
    const outY = Y + (back ? off : -off);
    const outX = X + (right ? off : -off);
    line(at([x0, outY, 0]), at([x1, outY, 0]), at([x0, Y, 0]), at([x1, Y, 0]), width);
    line(at([outX, y0, 0]), at([outX, y1, 0]), at([X, y0, 0]), at([X, y1, 0]), depth);
    const [foot0, head0] = foot
      .map((p): [Point, Point] => [at([...p, 0]), at([...p, Number(height) / 1000])])
      .sort((a, b) => a[0][0] - b[0][0])[0];
    const h = W < 760 ? 16 : 30;
    line([foot0[0] - h, foot0[1]], [head0[0] - h, head0[1]], foot0, head0, height);
    if (this.withPerson) {
      const p = this.standing(o, solid, this.pose.tilt);
      const px = left + p.x * k;
      const py = top + p.y * k;
      const s = p.scale * k;
      const outline = PERSON.map(([x, z]) => `${(px + x * s).toFixed(1)},${(py - z * s).toFixed(1)}`).join("L");
      person = `<path class="body" d="M${outline}Z"/>`;
      labels += `<text x="${px.toFixed(1)}" y="${(py - PERSON_HEIGHT * s - 18).toFixed(1)}">175 cm</text>`;
    }
    this.dims.innerHTML = `${person}<path class="ext" d="${extensions}"/><path d="${lines}"/>${labels}`;
  }

  // ---- hands

  private listen() {
    const { button, fingers } = this;
    const { signal } = this.listeners;
    button.addEventListener(
      "pointerdown",
      (e) => {
        if (!this.open) return;
        button.setPointerCapture(e.pointerId);
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
        this.pose.vy = 0;
        this.wake();
      },
      { signal },
    );
    button.addEventListener(
      "pointermove",
      (e) => {
        const finger = fingers.get(e.pointerId);
        if (!finger) return;
        const dx = e.clientX - finger.x;
        const dy = e.clientY - finger.y;
        const spread = () => {
          const [a, b] = [...fingers.values()];
          return Math.hypot(a.x - b.x, a.y - b.y);
        };
        const before = fingers.size > 1 ? spread() : 0;
        finger.x = e.clientX;
        finger.y = e.clientY;
        if (fingers.size > 1) {
          if (before > 9) this.zoom(spread() / before);
          return;
        }
        delete this.aim.yaw;
        delete this.aim.tilt;
        this.aimRate = 0;
        const { pose } = this;
        const now = performance.now();
        const speed = (dx * YAW_SPEED) / Math.max(0.004, (now - finger.t) / 1000);
        finger.t = now;
        pose.yaw += dx * YAW_SPEED;
        pose.vy = pose.vy * 0.6 + clamp(speed, -6, 6) * 0.4;
        pose.tilt = clamp(this.eyeTilt + pose.tilt + dy * TILT_SPEED, 0.05, 1.36) - this.eyeTilt;
        this.wake();
      },
      { signal },
    );
    const lift = (e: PointerEvent) => {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      // Held still before letting go: no spin.
      if (performance.now() - finger.t > 70 || this.stage.still) this.pose.vy = 0;
      fingers.delete(e.pointerId);
      this.wake();
    };
    button.addEventListener("pointerup", lift, { signal });
    button.addEventListener("pointercancel", lift, { signal });
    button.addEventListener(
      "wheel",
      (e) => {
        if (!this.open) return;
        e.preventDefault();
        this.zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022));
      },
      { signal, passive: false },
    );
    button.addEventListener(
      "dblclick",
      () => {
        if (!this.open) return;
        this.fit();
        this.wake();
      },
      { signal },
    );
  }
}
