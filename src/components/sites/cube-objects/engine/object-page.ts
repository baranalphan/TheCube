import { ASSETS } from "../site";
import { crosshair } from "./crosshair";
import { measure, sight, type Sight } from "./measure";
import { FULL, type Melt, type Skin } from "./melt";
import { SQUARE, type Piece } from "./piece";
import { Solid, turned, type Model, type SolidModel, type Turned } from "./solid";
import {
  clamp,
  context2d,
  hull,
  INK,
  loadImage,
  makeCanvas,
  part,
  reach,
  sleep,
  smooth,
  type Env,
  type Rect,
  type Vec2,
  type Vec3,
} from "./util";

export type View3dState = "closed" | "loading" | "open" | "failed";

export interface PageEvents {
  onStep(delta: number): void;
  /** The piece is asked to be steel, by a tap or a key. */
  onSteel(on: boolean): void;
  onView3d(state: View3dState): void;
  /** Whether the drawer is open; null where there is none. */
  onDrawer(open: boolean | null): void;
}

/** The page as every part of the engine sees it. q: canvas pixels per CSS pixel. */
export interface Page {
  W: number;
  H: number;
  q: number;
}

interface Sheet extends Piece {
  /** Render pixels to page pixels, and where the render starts on the page. */
  k: number;
  left: number;
  top: number;
  /** Pixels per metre at the piece. */
  scale: number;
  to(x: number, y: number, z: number): Vec3;
  outline: Vec2[];
  out: Vec3;
  sight: Sight;
  skin: Skin | null;
  /** Clear volume, steel, shadow. */
  pictures: HTMLImageElement[] | null;
  loading: Promise<void> | null;
  solid?: SolidModel;
  edges?: [Vec3, Vec3][];
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** From one piece to the next, ms, and when the floor changes to the new camera. */
const TRIP = 2100;
const TURN = 0.36;

/** How far the drawer comes out, metres. */
const DRAWER = 0.4;

/** At the two tables the eye always stays this far above the top, so the underside is never seen. */
const EYE_ABOVE: Record<string, number> = { "ping-pong-table": 0.62, "dining-table": 0.34 };

/** Every edge of the metal sheets once, the lowest first. */
function edgesOf(model: Model): [Vec3, Vec3][] {
  const found = new Map<string, [Vec3, Vec3]>();
  const name = (p: Vec3) => p.map((v) => Math.round(v * 60)).join();
  for (const [a, b, c, d, e, f, g, h, i, k] of model.q) {
    const corners = [
      [a - g, b - h, c - i],
      [a + g, b + h, c + i],
      [a + d + g * k, b + e + h * k, c + f + i * k],
      [a + d - g * k, b + e - h * k, c + f - i * k],
    ].map((p): Vec3 => [p[0], p[1], Math.max(0, p[2])]);
    corners.forEach((from, n) => {
      const to = corners[(n + 1) % 4];
      if (name(from) === name(to)) return;
      found.set([name(from), name(to)].sort().join("/"), from[2] > to[2] + 0.001 ? [to, from] : [from, to]);
    });
  }
  return [...found.values()].sort((a, b) => a[0][2] + a[1][2] - b[0][2] - b[1][2]);
}

/** The light climbs as one level line: black at the foot of the picture, white at its top. */
function levelMap(): HTMLCanvasElement {
  const canvas = makeCanvas(2, 256);
  const k = context2d(canvas);
  const g = k.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0, "#000");
  g.addColorStop(1, "#fff");
  k.fillStyle = g;
  k.fillRect(0, 0, 2, 256);
  return canvas;
}

/** The page of one piece: volume, steel and measures in the studio camera, the way to the next piece, and the 3D view. */
export class ObjectPage {
  readonly ground = makeCanvas();
  readonly solidCanvas = makeCanvas();
  readonly body = makeCanvas();
  /** The piece on show, or -1. */
  at = -1;
  three = false;

  private sheets: Sheet[];
  private ctx = context2d(this.body);
  private levels = levelMap();
  /** Raised with every change of piece, so that late answers find out they are late. */
  private turn = 0;
  private shown = false;
  private light = 0;
  private progress = 0;
  private over = false;
  private hold: boolean | null = null;
  private pointer = { x: -1e4, y: -1e4, on: false };
  private hidden = false;
  private frame = 0;
  private last = 0;
  private late = 0;
  private trip: { to: Sheet; seen: number; id: number } | null = null;
  private models: Record<string, Model> | null = null;
  private modelsLoading: Promise<void> | null = null;
  private crossFrame = 0;
  private timers = new Set<number>();

  // The 3D view: where it is, where it goes, and the drawer.
  private view: Solid | null = null;
  private spin = { yaw: 0, tilt: 0, z: 1, x: 0, y: 0, speed: 0 };
  private aim: { yaw: number | null; tilt: number | null; z: number; x: number; y: number; rate: number; on: boolean } =
    {
      yaw: null,
      tilt: null,
      z: 1,
      x: 0,
      y: 0,
      rate: 0,
      on: false,
    };
  private drawer = { open: false, x: 0, v: 0 };
  /** Tilt of the studio camera, and the middle of the piece in its picture. */
  private tilt0 = 0;
  private middle: Vec3 = [0, 0, 1];
  private spinFrame = 0;
  private spinLast = 0;
  private restTimer = 0;
  private restFrame = 0;
  private quality = 1;
  private pace = 0;
  private project3d: ((p: Vec3) => Vec2) | null = null;
  private eye: Vec3 = [0, 0, 0];
  private fingers = new Map<number, { x: number; y: number; t: number }>();
  private down: Vec2 | null = null;
  private moved = 0;

  constructor(
    pieces: Piece[],
    private env: Env,
    private page: Page,
    private melt: Melt,
    private button: HTMLElement,
    private cross: CanvasRenderingContext2D,
    /** Width of the photos beside the piece, px. */
    private photosWidth: () => number,
    /** The machine cannot keep up: draw fewer pixels. False once there is nothing left to save. */
    private fewerPixels: () => boolean,
    private events: PageEvents,
    signal: AbortSignal,
  ) {
    this.sheets = pieces.map((p) => ({
      ...p,
      k: 1,
      left: 0,
      top: 0,
      scale: 1,
      to: () => [0, 0, 1],
      outline: [],
      out: [0, 0, 0],
      sight: { near: [-1, -1], left: [0, 0] },
      skin: null,
      pictures: null,
      loading: null,
    }));
    this.solidCanvas.className = "co-solid";
    this.listen(signal);
  }

  private get sheet(): Sheet {
    return this.sheets[this.at];
  }

  private after(ms: number, then: () => void) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      then();
    }, ms);
    this.timers.add(id);
  }

  // ---- where a piece stands

  /** Small pieces look small and large ones large, a little gentler than true scale. */
  private place(o: Sheet) {
    const { W, H } = this.page;
    const { box, m: M, hi } = o.record;
    const [x0, y0, x1, y1] = box;
    const small = W <= 760;
    const c = M.slice(8, 11);
    const l = Math.hypot(...c);
    const n = c.map((v) => v / l);
    const d = M[0] * n[0] + M[1] * n[1] + M[2] * n[2];
    const px = Math.hypot(...[0, 1, 2].map((i) => M[i] - d * n[i])) / ((M[10] * hi[2]) / 2 + M[11]);
    const real = Math.max(x1 - x0, y1 - y0) / px;
    const all = Math.min((W * (small ? 0.86 : 0.6)) / 2.9, (H - (small ? 475 : 316)) / 2.16);
    const k = (all * (real / 2.9) ** (small ? -0.5 : -0.32)) / px;
    o.k = k;
    o.scale = k * px;
    o.left = W / 2 + (small ? 14 : 0) - ((x0 + x1) / 2) * k;
    o.top = (small ? (H - 205) / 2 : (H - 34) / 2) - ((y0 + y1) / 2) * k;
    o.to = (x, y, z) => {
      const w = M[8] * x + M[9] * y + M[10] * z + M[11];
      return [
        o.left + ((M[0] * x + M[1] * y + M[2] * z + M[3]) / w) * k,
        o.top + ((M[4] * x + M[5] * y + M[6] * z + M[7]) / w) * k,
        w,
      ];
    };
    const corners: Vec3[] = [0, o.Z].flatMap((z): Vec3[] => [
      [-o.X, -o.Y, z],
      [o.X, -o.Y, z],
      [o.X, o.Y, z],
      [-o.X, o.Y, z],
    ]);
    o.outline = hull(corners.map((p) => o.to(...p).slice(0, 2) as Vec2));
    const right = [M[0] - d * n[0], M[1] - d * n[1]];
    const length = Math.hypot(...right);
    o.out = [-right[0] / length, -right[1] / length, 0];
    o.sight = sight(o.to, o.size);
    this.melt.drop(o.skin);
    o.skin = null;
  }

  size() {
    const { W, H, q } = this.page;
    this.body.width = Math.round(W * q);
    this.body.height = Math.round(H * q);
    this.sheets.forEach((o) => this.place(o));
    if (this.at < 0) return;
    const o = this.sheet;
    this.drawGround(o);
    if (this.three) {
      this.close3d();
      this.after(60, () => this.open3d());
    }
    if (!this.shown) return;
    this.dress(o);
    this.draw();
    this.stir();
  }

  // ---- pictures

  private load(o: Sheet): Promise<void> {
    const { id } = o.record;
    o.loading ??= Promise.all(
      [`glass/${id}`, `cut/${id}`, `shadow/${id}-p`].map((name) => loadImage(`${ASSETS}/${name}.webp`)),
    )
      .then((pictures) => {
        o.pictures = pictures;
      })
      .catch(async () => {
        await sleep(1500);
        o.loading = null;
        // Only the piece on show is worth another try.
        if (o.at === this.at) await this.load(o);
      });
    return o.loading;
  }

  private loadModels(): Promise<void> {
    this.modelsLoading ??= fetch(`${ASSETS}/models.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(Error(String(r.status)))))
      .then((models: Record<string, Model>) => {
        this.models = models;
      })
      .catch(() => {
        this.modelsLoading = null;
      });
    return this.modelsLoading;
  }

  /** Makes the pictures of a piece ready for the screen and lets go of all others. */
  private dress(o: Sheet, keep?: Sheet) {
    if (!o.pictures) return;
    const at = (r: number[]) => r.map((v) => v * o.k) as Rect;
    const [clear, steel] = o.pictures;
    o.skin ??= this.melt.skin(clear, at(o.record.crop), steel, at(o.record.cut), this.levels, this.page.q, 0.24);
    for (const other of this.sheets) {
      if (other === o || other === keep || !other.skin) continue;
      this.melt.drop(other.skin);
      other.skin = null;
    }
  }

  // ---- drawing

  private get textScale() {
    return this.page.W > 760 ? 1 : 0.9;
  }

  private clean() {
    const { W, H, q } = this.page;
    this.ctx.setTransform(q, 0, 0, q, 0, 0);
    this.ctx.clearRect(0, 0, W, H);
  }

  private shadow(o: Sheet, alpha: number) {
    if (alpha <= 0 || !o.pictures) return;
    const [a, b, w, h] = o.record.sh;
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(o.pictures[2], o.left + a * o.k, o.top + b * o.k, w * o.k, h * o.k);
    this.ctx.globalAlpha = 1;
  }

  private measures(o: Sheet, grown: number) {
    measure(this.ctx, this.env.mono, o.to, o.size, o.sight, o.out, grown, this.textScale);
  }

  private draw() {
    this.clean();
    const o = this.at < 0 ? null : this.sheet;
    if (!o || this.three || !this.shown || !o.skin) return;
    this.shadow(o, 1);
    this.melt.paint(this.ctx, o.skin, o.left, o.top, this.light);
    const t = clamp((this.light / FULL - 0.55) / 0.45, 0, 1);
    if (t > 0.01) this.measures(o, smooth(t));
  }

  /** The squares of the floor in the camera of the piece, drawn once. */
  private drawGround(o: Sheet) {
    const { W, H } = this.page;
    const d = Math.min(devicePixelRatio || 1, 2);
    const n = Math.max(10, Math.round(Math.max(o.nx, o.ny) * 0.9));
    this.ground.width = W * d;
    this.ground.height = H * d;
    const k = context2d(this.ground);
    k.setTransform(d, 0, 0, d, 0, 0);
    k.lineWidth = 1;
    const fade = (x: number, y: number, strength: number) =>
      strength *
      Math.exp(-Math.hypot(Math.max(0, Math.abs(x) - o.X), Math.max(0, Math.abs(y) - o.Y)) / (n * SQUARE * 0.38));
    const line = (a: Vec2, b: Vec2, alpha: number) => {
      const p = o.to(...a, 0);
      const r = o.to(...b, 0);
      if (p[2] < 0.4 || r[2] < 0.4 || alpha < 0.008) return;
      k.strokeStyle = `rgba(0,0,0,${alpha})`;
      k.beginPath();
      k.moveTo(p[0], p[1]);
      k.lineTo(r[0], r[1]);
      k.stroke();
    };
    for (let i = -n; i <= o.nx + n; i++)
      for (let j = -n; j <= o.ny + n; j++) {
        const x = -o.X + i * SQUARE;
        const y = -o.Y + j * SQUARE;
        if (i < o.nx + n) line([x, y], [x + SQUARE, y], fade(x + SQUARE / 2, y, j % 5 ? 0.12 : 0.25));
        if (j < o.ny + n) line([x, y], [x, y + SQUARE], fade(x, y + SQUARE / 2, i % 5 ? 0.12 : 0.25));
      }
  }

  /** Runs until the piece has reached the look it should have. */
  private stir() {
    if (this.frame || this.at < 0 || this.three || !this.shown) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.beat);
  }

  private beat = (t: number) => {
    this.frame = 0;
    if (this.at < 0 || this.three || !this.shown || !this.sheet.skin) return;
    if (this.last) {
      this.late = t - this.last > 52 ? this.late + 1 : 0;
      if (this.late > 7) {
        this.late = 0;
        this.last = 0;
        if (this.fewerPixels()) return;
        this.melt.simple();
      }
    }
    const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 0.016;
    this.last = t;
    let goal = 0;
    if (this.hold !== null) goal = this.hold ? FULL : 0;
    else if (this.pointer.on) {
      const d = reach(this.sheet.outline, this.pointer.x, this.pointer.y);
      this.over = d <= (this.over ? 22 : 2);
      goal = this.over ? FULL : 0;
    } else this.over = false;
    if (this.light === 0) this.progress = 0;
    const was = this.light;
    this.progress = this.env.still ? (goal ? 1 : 0) : clamp(this.progress + (goal ? dt / 1.7 : -dt / 1.05), 0, 1);
    const u = this.progress;
    this.light = FULL * u * u * u * (u * (u * 6 - 15) + 10);
    this.draw();
    if (this.light !== goal || was !== this.light) this.frame = requestAnimationFrame(this.beat);
  };

  /** The pointer over the page of a piece. */
  private line = () => {
    if (this.at < 0) return;
    const { W, H, q } = this.page;
    this.cross.setTransform(q, 0, 0, q, 0, 0);
    this.cross.clearRect(0, 0, W, H);
    if (!this.env.fine || !this.pointer.on || this.three || this.hidden) return;
    const x = Math.round(this.pointer.x) + 0.5;
    const y = Math.round(this.pointer.y) + 0.5;
    crosshair(this.cross, this.env.mono, { x, y, W, H, scale: this.sheet.scale, box: 8, strong: true });
  };

  // ---- from one piece to the next

  private edges(o: Sheet) {
    const model = this.models?.[o.record.id];
    if (model) o.edges ??= edgesOf(model);
    return o.edges;
  }

  private lines(o: Sheet, t: number, alpha: number) {
    const edges = this.edges(o);
    if (!edges || t <= 0 || alpha <= 0) return;
    const { ctx } = this;
    ctx.beginPath();
    edges.forEach(([a, b], i) => {
      const u = easeOut(clamp((t - (i / edges.length) * 0.55) / 0.45, 0, 1));
      if (u <= 0) return;
      const from = o.to(...a);
      const to = o.to(...b);
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u);
    });
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** The old piece is rubbed out line by line, the new one is drawn line by line on the very same spot. */
  private travel(a: Sheet, b: Sheet, turn: number, done: () => void) {
    const again = this.trip?.to === a ? this.trip : null;
    const light = again ? 0 : this.light;
    const seen = again ? Math.max(0.02, again.seen) : 1;
    const dims = again ? 0 : clamp((light / FULL - 0.3) / 0.62, 0, 1);
    const start = performance.now();
    let changed = false;
    if (this.trip) cancelAnimationFrame(this.trip.id);
    this.dress(a, b);
    this.dress(b, a);
    const trip = { to: b, seen: 0, id: 0 };
    this.trip = trip;
    const floor = this.ground.style;
    const step = () => {
      if (turn !== this.turn || this.at < 0) {
        if (this.trip === trip) this.trip = null;
        floor.opacity = "";
        return;
      }
      const t = clamp((performance.now() - start) / TRIP, 0, 1);
      this.clean();
      const old = 1 - easeInOut(part(t, 0, 0.2));
      const now = easeInOut(part(t, 0.7, 1));
      this.shadow(a, old);
      this.shadow(b, now);
      if (old > 0 && a.skin) this.melt.paint(this.ctx, a.skin, a.left, a.top, light * old, old * seen);
      if (now > 0 && b.skin) this.melt.paint(this.ctx, b.skin, b.left, b.top, 0, now);
      this.lines(a, 1 - easeInOut(part(t, 0.16, 0.42)), part(t, 0, 0.12));
      this.lines(b, part(t, 0.36, 0.78), 1 - easeInOut(part(t, 0.8, 1)));
      trip.seen = now;
      const d = dims * (1 - part(t, 0, 0.12));
      if (d > 0.01) this.measures(a, d);
      if (!changed && t >= TURN) {
        changed = true;
        this.drawGround(b);
      }
      floor.opacity = String(changed ? part(t, TURN, TURN + 0.3) : 1 - part(t, 0.05, TURN));
      if (t < 1) {
        trip.id = requestAnimationFrame(step);
        return;
      }
      this.trip = null;
      floor.opacity = "";
      this.dress(b);
      done();
    };
    step();
  }

  /** arrive: called instead of the way from piece to piece when the visitor comes from the first page. */
  show(index: number, arrive?: () => void) {
    if (index === this.at) return;
    const { still, fine } = this.env;
    const old = this.at < 0 ? null : this.sheet;
    const reopen = this.three;
    if (reopen) this.close3d();
    const o = this.sheets[index];
    const turn = ++this.turn;
    this.at = index;
    this.shown = false;
    this.hold = null;
    if (!old || still) this.light = 0;
    this.events.onSteel(false);
    const count = this.sheets.length;
    const before = this.sheets[(index + count - 1) % count];
    const after = this.sheets[(index + 1) % count];

    const rest = (wait: number) => {
      if (turn !== this.turn) return;
      this.light = 0;
      this.shown = true;
      this.draw();
      this.line();
      void this.loadModels();
      this.after(wait, () => {
        if (turn !== this.turn) return;
        if (reopen) {
          this.open3d();
          return;
        }
        if (!fine) this.hold = true;
        this.stir();
      });
      void this.load(after).then(() => this.load(before));
    };

    const waits = [this.load(o), arrive && !still ? sleep(60) : null];
    if (old && !still) waits.push(this.load(old), this.loadModels());
    void Promise.all(waits).then(() => {
      if (turn !== this.turn) return;
      if (old && !still) {
        this.line();
        this.travel(old, o, turn, () => rest(60));
        return;
      }
      this.drawGround(o);
      this.dress(o);
      rest(still ? 0 : 700);
      arrive?.();
    });
  }

  leave() {
    if (this.three) this.close3d();
    this.turn++;
    this.at = -1;
    this.shown = false;
    this.draw();
  }

  // ---- 3D

  private lowest(o: Sheet, s: SolidModel) {
    const above = EYE_ABOVE[o.record.id];
    if (!above) return 0.05;
    const l = Math.hypot(...s.eye.map((v, i) => v - s.centre[i]));
    return Math.asin(clamp((o.size[2] + above - s.centre[2]) / l, 0, 0.9));
  }

  private async prepare(o: Sheet): Promise<SolidModel> {
    await this.loadModels();
    const model = this.models?.[o.record.id];
    if (!model) throw Error("No model");
    this.view ??= new Solid(this.solidCanvas);
    if (!o.solid) {
      const shadow = await loadImage(`${ASSETS}/shadow/${o.record.id}.webp`);
      o.solid ??= this.view.add(o, model, shadow);
    }
    return o.solid;
  }

  open3d() {
    if (this.at < 0 || this.three) return;
    const o = this.sheet;
    const turn = this.turn;
    this.events.onView3d("loading");
    this.prepare(o)
      .then((s) => {
        if (turn !== this.turn || this.three) return;
        this.three = true;
        this.draw();
        this.line();
        const E = s.eye;
        const { still } = this.env;
        this.tilt0 = Math.atan2(E[2] - s.centre[2], Math.hypot(E[0], E[1]));
        const c = turned(o, s, 0, 0).to(s.centre);
        this.middle = c;
        const low = this.lowest(o, s);
        this.spin = {
          yaw: 0,
          tilt: Math.max(0, low - this.tilt0),
          z: 1,
          speed: 0,
          x: o.left + c[0] * o.k,
          y: o.top + c[1] * o.k,
        };
        this.drawer = { open: false, x: 0, v: 0 };
        s.out = 0;
        this.solidCanvas.classList.add("is-on");
        this.button.dataset.turn = "";
        this.events.onView3d("open");
        this.events.onDrawer(s.model.mq === undefined ? null : false);
        // It opens in the pose of the photo and turns to show its other side, so it is clear that it can be turned.
        const a0 = Math.atan2(E[0], -E[1]);
        const e1 = turned(o, s, 0.01, 0).eye;
        const sign = Math.sign(Math.atan2(e1[0], -e1[1]) - a0);
        this.aim.yaw = still ? 0 : (-Math.sign(a0) * 0.62 - a0) * sign;
        this.aim.tilt = clamp(this.tilt0 + 0.08, Math.max(0.2, low + 0.04), 0.7) - this.tilt0;
        this.aim.rate = 3;
        this.fit(o, s);
        this.wake();
      })
      .catch(() => {
        if (turn === this.turn) this.events.onView3d("failed");
      });
  }

  close3d() {
    if (!this.three) return;
    this.three = false;
    cancelAnimationFrame(this.spinFrame);
    cancelAnimationFrame(this.restFrame);
    clearTimeout(this.restTimer);
    this.spinFrame = 0;
    this.fingers.clear();
    this.solidCanvas.classList.remove("is-on");
    delete this.button.dataset.turn;
    this.button.style.cursor = "";
    this.events.onView3d("closed");
    this.events.onDrawer(null);
    this.light = 0;
    this.draw();
    if (!this.env.fine) this.hold = true;
    this.after(180, () => this.stir());
  }

  /** The piece keeps the size it has on its page; it only steps back if it would not fit while it turns. */
  private fit(o: Sheet, s: SolidModel) {
    const { W, H } = this.page;
    const small = W < 760;
    const [x, y, z] = o.record.hi;
    const tilt = this.aim.tilt ?? this.spin.tilt;
    let [l, u, d] = [0, 0, 0];
    for (let i = 0; i < 12; i++) {
      const view = turned(o, s, (i * Math.PI) / 6, tilt);
      for (const [px, py] of [
        [-x, -y],
        [x, -y],
        [x, y],
        [-x, y],
      ])
        for (const h of [0, z]) {
          const q = view.to([px, py, h]);
          l = Math.max(l, Math.abs(q[0] - this.middle[0]));
          u = Math.max(u, this.middle[1] - q[1]);
          d = Math.max(d, q[1] - this.middle[1]);
        }
    }
    const top = small ? 150 : 116;
    const bottom = small ? 390 : 150;
    const side = small ? 44 : this.photosWidth() + 78;
    const free = H - top - bottom;
    const { aim } = this;
    aim.z = Math.min((W - side * 2) / (2 * l * o.k), free / ((u + d) * o.k), 1);
    aim.x = W / 2;
    aim.y = top + (free - (u + d) * o.k * aim.z) / 2 + u * o.k * aim.z;
    aim.on = true;
  }

  /** The drawer runs out on its slides; on the way in the damper catches it and draws it shut. */
  private slide(dt: number): boolean {
    const p = this.drawer;
    if (p.open ? p.x >= DRAWER : p.x <= 0) {
      p.v = 0;
      return false;
    }
    if (this.env.still) {
      p.x = p.open ? DRAWER : 0;
      return true;
    }
    const h = dt / 4;
    for (let i = 0; i < 4; i++) {
      if (p.open) p.v += (26 * (DRAWER - p.x) - 10.2 * p.v) * h;
      else {
        const want = p.x > 0.085 ? -1.05 : -(0.022 + p.x * 1.5);
        p.v += (want - p.v) * (p.x > 0.085 ? 7 : 20) * h;
      }
      p.x += p.v * h;
    }
    if (p.open && DRAWER - p.x < 0.0008) {
      p.x = DRAWER;
      p.v = 0;
    }
    if (!p.open && p.x < 0.0004) {
      p.x = 0;
      p.v = 0;
    }
    return true;
  }

  toggleDrawer() {
    if (!this.three) return;
    this.drawer.open = !this.drawer.open;
    this.events.onDrawer(this.drawer.open);
    this.wake();
  }

  /** Whether a point of the page is on the front of the drawer. */
  private onDrawerFront(x: number, y: number): boolean {
    const project = this.project3d;
    if (!this.three || !project || this.sheet.solid?.model.mq === undefined || this.eye[1] > -0.3) return false;
    const s = this.drawer.x;
    const front: Vec3[] = [
      [-0.689, -0.3 - s, 0.6],
      [0.689, -0.3 - s, 0.6],
      [0.689, -0.27 - s, 0.742],
      [-0.689, -0.27 - s, 0.742],
    ];
    return reach(front.map(project), x, y) <= 0;
  }

  private wake() {
    clearTimeout(this.restTimer);
    cancelAnimationFrame(this.restFrame);
    if (this.spinFrame) return;
    this.spinLast = 0;
    this.spinFrame = requestAnimationFrame(this.tick);
  }

  private tick = (t: number) => {
    const { solid } = this.sheet;
    if (!this.three || !solid) return;
    const { spin, aim } = this;
    const dt = this.spinLast ? Math.min(0.05, (t - this.spinLast) / 1000) : 0.016;
    if (this.spinLast) {
      this.pace = this.pace * 0.9 + (t - this.spinLast) * 0.1;
      if (this.pace > 34 && this.quality > 0.5) {
        this.quality = this.quality > 0.75 ? 0.75 : 0.5;
        this.pace = 16;
      }
    }
    this.spinLast = t;
    let on = this.slide(dt);
    solid.out = this.drawer.x;
    if (aim.on) {
      const e = this.env.still ? 1 : 1 - Math.exp(-dt * (aim.rate || 7));
      let far = 0;
      for (const key of ["z", "x", "y", "yaw", "tilt"] as const) {
        const goal = aim[key];
        if (goal === null) continue;
        const d = goal - spin[key];
        spin[key] += d * e;
        far = Math.max(far, Math.abs(d) * (key === "x" || key === "y" ? 0.01 : 1));
      }
      if (far < 0.002) {
        aim.on = false;
        aim.rate = 0;
        aim.yaw = aim.tilt = null;
      } else on = true;
    }
    if (!this.fingers.size && Math.abs(spin.speed) > 0.02) {
      spin.yaw += spin.speed * dt;
      spin.speed *= Math.exp(-dt * 3.2);
      on = true;
    } else if (!this.fingers.size) spin.speed = 0;
    this.paint3d();
    if (on || this.fingers.size) {
      this.spinFrame = requestAnimationFrame(this.tick);
      return;
    }
    this.spinFrame = 0;
    clearTimeout(this.restTimer);
    this.restTimer = window.setTimeout(() => this.settle(true), 60);
  };

  private placing(o: Sheet, s: SolidModel) {
    const { spin, middle: c } = this;
    const k = o.k * spin.z;
    const view = turned(o, s, spin.yaw, spin.tilt);
    return { view, at: { left: spin.x - c[0] * k, top: spin.y - c[1] * k, k, W: this.page.W, H: this.page.H } };
  }

  /** At rest the picture is refined until it is as smooth as a studio render; then nothing runs any more. */
  private settle(first: boolean) {
    const o = this.sheet;
    if (!this.three || this.spinFrame || !this.view || !o.solid) return;
    const { view, at } = this.placing(o, o.solid);
    const q = Math.min(devicePixelRatio || 1, 2);
    const n = this.view.rest(first, o, o.solid, view, at, q, 9);
    if (!n) {
      this.view.draw(o, o.solid, view, at, q, 30);
      return;
    }
    if (n > 3) this.view.show();
    if (n < 40) this.restFrame = requestAnimationFrame(() => this.settle(false));
  }

  /** One quick picture with its measures. */
  paint3d() {
    const o = this.sheet;
    if (!this.view || !o.solid) return;
    const { view, at }: { view: Turned; at: ReturnType<ObjectPage["placing"]>["at"] } = this.placing(o, o.solid);
    this.view.draw(o, o.solid, view, at, Math.min(devicePixelRatio || 1, 1.5) * this.quality, 12);
    const project = (p: Vec3): Vec2 => {
      const q = view.to(p);
      return [at.left + q[0] * at.k, at.top + q[1] * at.k];
    };
    this.project3d = project;
    this.eye = view.eye;
    this.clean();
    const to = (x: number, y: number, z: number) => project([x, y, z]);
    const out = [0, 1].map((j) => -(view.A[0][j] * view.right[0] + view.A[1][j] * view.right[1]));
    const l = Math.hypot(...out);
    measure(this.ctx, this.env.mono, to, o.size, sight(to, o.size), [out[0] / l, out[1] / l, 0], 1, this.textScale);
  }

  private zoom(factor: number) {
    const { aim } = this;
    aim.z = clamp((aim.on ? aim.z : this.spin.z) * factor, 0.25, 4);
    if (!aim.on) {
      aim.x = this.spin.x;
      aim.y = this.spin.y;
    }
    aim.on = true;
    this.wake();
  }

  // ---- pointer

  private drag(e: PointerEvent) {
    const p = this.fingers.get(e.pointerId);
    const o = this.sheet;
    if (!p || !o.solid) return;
    if (this.down) this.moved = Math.max(this.moved, Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]));
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    const apart = () => {
      const [a, b] = [...this.fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const before = this.fingers.size > 1 ? apart() : 0;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.fingers.size > 1) {
      if (before > 9) this.zoom(apart() / before);
      return;
    }
    this.aim.yaw = this.aim.tilt = null;
    this.aim.rate = 0;
    const t = performance.now();
    this.spin.yaw += dx * 0.0075;
    this.spin.speed = this.spin.speed * 0.6 + clamp((dx * 0.0075) / Math.max(0.004, (t - p.t) / 1000), -6, 6) * 0.4;
    p.t = t;
    this.spin.tilt = clamp(this.tilt0 + this.spin.tilt + dy * 0.005, this.lowest(o, o.solid), 1.36) - this.tilt0;
    this.wake();
  }

  private listen(signal: AbortSignal) {
    const { button } = this;
    const lift = (e: PointerEvent) => {
      if (this.fingers.delete(e.pointerId) && this.three) this.wake();
    };
    button.addEventListener(
      "pointermove",
      (e) => {
        if (this.at < 0) return;
        if (this.down) this.moved = Math.max(this.moved, Math.abs(e.clientX - this.down[0]));
        if (this.three && this.fingers.size) this.drag(e);
        else button.style.cursor = this.three && this.onDrawerFront(e.clientX, e.clientY) ? "pointer" : "";
      },
      { signal },
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType === "touch" || this.at < 0) return;
        const target = e.target instanceof Element ? e.target : null;
        const covered = !!target?.closest("[data-cover]");
        this.pointer = { x: e.clientX, y: e.clientY, on: !covered };
        const control = target?.closest("button, a, dialog");
        this.hidden = !!control && control !== button;
        this.crossFrame ||= requestAnimationFrame(() => {
          this.crossFrame = 0;
          this.line();
        });
        if (this.three) return;
        if (!covered) this.hold = null;
        this.stir();
      },
      { signal },
    );
    document.documentElement.addEventListener(
      "pointerleave",
      () => {
        this.pointer.on = false;
        this.line();
        this.stir();
      },
      { signal },
    );
    button.addEventListener(
      "pointerdown",
      (e) => {
        this.down = [e.clientX, e.clientY];
        this.moved = 0;
        if (!this.three) return;
        button.setPointerCapture(e.pointerId);
        this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
        this.spin.speed = 0;
        this.wake();
      },
      { signal },
    );
    button.addEventListener(
      "pointerup",
      (e) => {
        const p = this.fingers.get(e.pointerId);
        if (p && performance.now() - p.t > 70) this.spin.speed = 0;
        lift(e);
        if (!this.three && this.down && e.pointerType === "touch") {
          const x = e.clientX - this.down[0];
          if (Math.abs(x) > 50 && Math.abs(x) > 1.4 * Math.abs(e.clientY - this.down[1]))
            this.events.onStep(x < 0 ? 1 : -1);
        }
        this.down = null;
      },
      { signal },
    );
    button.addEventListener(
      "pointercancel",
      (e) => {
        lift(e);
        this.down = null;
      },
      { signal },
    );
    button.addEventListener(
      "wheel",
      (e) => {
        if (!this.three) return;
        e.preventDefault();
        this.zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022));
      },
      { passive: false, signal },
    );
    button.addEventListener(
      "dblclick",
      () => {
        const o = this.sheet;
        if (!this.three || !o.solid) return;
        this.fit(o, o.solid);
        this.wake();
      },
      { signal },
    );
    // A tap or the Enter key; a mouse already has the piece under it.
    button.addEventListener(
      "click",
      (e) => {
        const { moved } = this;
        this.moved = 0;
        if (this.three) {
          if (moved < 6 && this.onDrawerFront(e.clientX, e.clientY)) this.toggleDrawer();
          return;
        }
        const touch = e instanceof PointerEvent && e.pointerType === "touch";
        if (moved > 12 || this.at < 0 || (e.detail && !touch)) return;
        this.hold = this.light < FULL * 0.5;
        this.events.onSteel(this.hold);
        this.stir();
      },
      { signal },
    );
  }

  dispose() {
    this.turn++;
    this.at = -1;
    for (const id of [this.frame, this.crossFrame, this.spinFrame, this.restFrame, this.trip?.id ?? 0])
      cancelAnimationFrame(id);
    clearTimeout(this.restTimer);
    this.timers.forEach((id) => clearTimeout(id));
    this.view?.dispose();
  }
}
