import { ASSETS } from "../site";
import { crosshair } from "./crosshair";
import { measure } from "./measure";
import { FULL, type Melt, type Skin } from "./melt";
import type { Page } from "./object-page";
import { SQUARE, type Piece } from "./piece";
import { PLANS, type Plan } from "./plan";
import {
  clamp,
  context2d,
  DIM,
  hull,
  INK,
  makeCanvas,
  pad2,
  PAPER,
  reach,
  smooth,
  type Env,
  type Rect,
  type Vec2,
  type Vec3,
} from "./util";
import { Volumes } from "./volumes";

export interface FloorStrings {
  object: string;
  soon: string;
  /** Two lines, at most 14 letters each. */
  sentence: [string, string];
}

/** A box on the floor: its middle, and half its footprint with its height. */
interface Box {
  x: number;
  y: number;
  X: number;
  Y: number;
  Z: number;
}

interface Thing extends Box {
  piece: Piece;
  n: number;
  /** Light: how far it has climbed, and how fast. */
  r: number;
  v: number;
  /** How much of it stands beside the piece looked at: in time, and eased. */
  k: number;
  e: number;
  /** How much of it stands in all. */
  grown: number;
  born: number;
  steel: HTMLImageElement;
  glass: HTMLImageElement;
  shade: HTMLImageElement;
  high: HTMLImageElement;
  skin: Skin | null;
  crop: HTMLCanvasElement | null;
  pool: { canvas: HTMLCanvasElement; w: number; h: number } | null;
  drawn: string;
}

interface Frame extends Box {
  h: number;
}

interface Bounds {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

const K = Math.SQRT1_2;
/** Empty rim around the pictures of the clear volumes, metres. */
const RIM = 0.3;
/** From here the foot of a piece begins to light up, px. */
const NEAR = 44;
/** What stays of the other pieces while one is looked at. */
const TRACE = 0.15;
const ISO: Vec3 = [-K, K, 0];

const across = (x: number, y: number) => (x - y) * K;
const upward = (x: number, y: number, z: number) => (x + y) * K * 0.5 + z * 0.8660254;
const seconds = () => performance.now() / 1000;
/** An image knows its size before it can be drawn, so the size alone is not enough. */
const loaded = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;
const near = (a: number, b: number, t: number) => (Math.abs(a - b) < t ? b : a);
/** On the piece: all of it. Next to it: only the foot. */
const goalOf = (d: number) => (d <= 12 ? FULL : d < NEAR ? FULL * 0.24 * (1 - d / NEAR) : 0);
/** Nothing in the middle of the window, all at its edge. */
const edgeEase = (p: number) => Math.sign(p) * smooth(clamp((Math.abs(p) - 0.7) / 0.27, 0, 1));

/**
 * The first page: clear volumes on a floor of 10 cm squares. The piece under the pointer turns into
 * steel, the camera comes closer and the others sink to a trace. What does not change is drawn once
 * and only moved, and nothing is drawn while nothing moves.
 */
export class Floor {
  readonly canvas = makeCanvas();
  /** The list of pieces lies over the right side of the floor. */
  indexOpen = false;
  /** Everything is on its way or there; before, the floor costs nothing. */
  ready = false;

  private g = context2d(this.canvas, { alpha: false });
  private volumes = new Volumes();
  private things: Thing[] = [];
  private frames: Frame[] = [];
  private W = 0;
  private H = 0;
  /** Pixels per metre; canvas pixels per CSS pixel, and the most of them this machine can take. */
  private S = 120;
  private q = 1;
  private cap = 2;
  private pan = { x: 0, y: 0 };
  private soft = { x: 0, y: 0 };
  private want = { x: 0, y: 0 };
  private limits = { cx: 0, cy: 0, l: 0, r: 0, d: 0, u: 0 };
  /** The crosshair, and the pointer it follows. */
  private m = { x: -1, y: -1 };
  private pointer = { x: 0, y: 0 };
  private seen: boolean;
  private hide = false;
  private keyed = false;
  private held: { x: number; y: number; d: number } | null = null;
  private focus = -1;
  private nearFrame = -1;
  // The camera: how close, and where. close: the piece it has gone to. away: how far all else has stepped back.
  private Z = 1;
  private TX = 0;
  private TY = 0;
  private cam = { z: 1, x: 0, y: 0 };
  private candidate = -1;
  private since = 0;
  private close = -1;
  private from = 0;
  private away = 0;
  private sizes: { thing: Thing | null; t: number } = { thing: null, t: 0 };
  private tag = { i: -1, at: 0, x: 0, y: 0, close: -1 };
  private words: { canvas: HTMLCanvasElement; at: Bounds; end: number[] } | null = null;
  // Finished pictures of the floor: only the squares, and with shadows, words and frames.
  private bare: HTMLCanvasElement | null = null;
  private base: HTMLCanvasElement | null = null;
  private baseMade = -1;
  /** Counts what was made ready, so that a finished picture knows when it is out of date. */
  private made = 0;
  private composed = -1;
  private composedAt: Rect = [0, 0, 1, 1];
  private lit = false;
  private born = 1e9;
  private on = false;
  private frame = 0;
  private last = 0;
  private slow = 0;
  private drawn = "";
  private crossDrawn = "";
  private notesGone = 0;

  constructor(
    private pieces: Piece[],
    private env: Env,
    private page: Page,
    private melt: Melt,
    private cross: CanvasRenderingContext2D,
    private notes: HTMLElement[],
    private strings: FloorStrings,
    private onOpen: (index: number) => void,
    private onTouch: () => void,
    signal: AbortSignal,
  ) {
    this.seen = !env.fine;
    this.listen(signal);
  }

  // ---- the plan

  private get plan(): Plan {
    return PLANS[this.W / this.H < 0.95 ? "tall" : "wide"];
  }

  private get wide() {
    return this.W > 760;
  }

  private sx = (x: number, y: number) => this.W / 2 + (across(x, y) - this.pan.x) * this.S;
  private sy = (x: number, y: number, z: number) => this.H / 2 - (upward(x, y, z) - this.pan.y) * this.S;
  private to = (x: number, y: number, z: number): Vec2 => [
    this.sx(x, y) * this.Z + this.TX,
    this.sy(x, y, z) * this.Z + this.TY,
  ];

  /** The place on the floor under a point of the page, metres. */
  private under(X: number, Y: number): Vec2 {
    const a = ((X - this.TX) / this.Z - this.W / 2) / this.S + this.pan.x;
    const b = -((Y - this.TY) / this.Z - this.H / 2) / this.S + this.pan.y;
    return [b / K + a / K / 2, b / K - a / K / 2];
  }

  private corners({ x, y, X, Y }: Box, z0: number, z1: number): Vec2[] {
    return [z0, z1].flatMap((z) => [
      this.to(x - X, y - Y, z),
      this.to(x + X, y - Y, z),
      this.to(x + X, y + Y, z),
      this.to(x - X, y + Y, z),
    ]);
  }

  private outline(box: Box): Vec2[] {
    const c = this.corners(box, 0, box.Z);
    return [c[0], c[1], c[5], c[6], c[7], c[3]];
  }

  private bounds(plan: Plan): Bounds {
    const b = { u0: 9, u1: -9, v0: 9, v1: -9 };
    const add = (u0: number, u1: number, v0: number, v1: number) => {
      b.u0 = Math.min(b.u0, u0);
      b.u1 = Math.max(b.u1, u1);
      b.v0 = Math.min(b.v0, v0);
      b.v1 = Math.max(b.v1, v1);
    };
    for (const t of this.things) {
      const [a, c, d, e, rim] = t.piece.record.iso;
      const u = across(t.x, t.y);
      const v = upward(t.x, t.y, 0);
      add(u + a + rim, u + c - rim, v + d + rim - 0.2, v + e - rim);
    }
    const P = plan.end;
    for (const [i, j] of [
      [0, 2],
      [1, 3],
      [0, 3],
      [1, 2],
      [4, 6],
      [4, 7],
    ]) {
      const u = across(P[i], P[j]);
      const v = upward(P[i], P[j], 0);
      add(u, u, v, v);
    }
    return b;
  }

  /** How far one can go: to the outermost empty frame and a step beyond it. */
  private reachable(b: Bounds) {
    const { W, H, S } = this;
    let { u0, u1, v0, v1 } = b;
    for (const f of this.frames)
      for (const [a, c] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const x = f.x + a * f.X;
        const y = f.y + c * f.Y;
        u0 = Math.min(u0, across(x, y));
        u1 = Math.max(u1, across(x, y));
        v0 = Math.min(v0, upward(x, y, 0));
        v1 = Math.max(v1, upward(x, y, f.Z));
      }
    const cx = (b.u0 + b.u1) / 2;
    const cy = (b.v0 + b.v1) / 2 + (this.wide ? 13 : 6) / S;
    const hw = W / 2 / S;
    const hh = H / 2 / S;
    const rim = 0.35;
    return {
      cx,
      cy,
      l: Math.max(0, cx - hw - u0 + rim),
      r: Math.max(0, u1 + rim - cx - hw),
      d: Math.max(0, cy - hh - v0 + rim + 30 / S),
      u: Math.max(0, v1 + rim + 70 / S - cy - hh),
    };
  }

  // ---- getting ready

  /** Loads the pictures. Called once, when the first page is shown for the first time. */
  prepare() {
    if (this.ready) return;
    this.ready = true;
    const picture = (name: string) => {
      const image = new Image();
      image.src = `${ASSETS}/${name}.webp`;
      return image;
    };
    this.things = this.pieces.map((piece) => {
      const { id } = piece.record;
      return {
        piece,
        n: piece.at,
        x: 0,
        y: 0,
        X: piece.X,
        Y: piece.Y,
        Z: piece.Z,
        r: 0,
        v: 0,
        k: 1,
        e: 1,
        grown: 0,
        born: this.env.still ? -9 : 1e9,
        steel: picture(`steel/${id}`),
        glass: picture(`glass/floor/${id}`),
        shade: picture(`shadow/${id}-f`),
        high: picture(`h/${id}-f`),
        skin: null,
        crop: null,
        pool: null,
        drawn: "",
      };
    });
    for (const t of this.things)
      for (const image of [t.steel, t.glass, t.shade, t.high]) image.onload = () => this.dress(t);
  }

  private sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = makeCanvas(Math.ceil(w * this.q), Math.ceil(h * this.q));
    const k = context2d(canvas);
    k.scale(this.q, this.q);
    k.imageSmoothingQuality = "high";
    return [canvas, k];
  }

  private dress(t: Thing) {
    if (!this.W) return;
    const [a, b, c, d] = t.piece.record.iso;
    this.made++;
    if (loaded(t.steel) && loaded(t.glass) && loaded(t.high)) {
      this.melt.drop(t.skin);
      t.skin = null;
      if (!t.crop) {
        // The clear volume without its rim, fading out at the sides.
        const n = t.glass.naturalWidth / (b - a + RIM * 2);
        const crop = makeCanvas(Math.round((b - a) * n), Math.round((d - c) * n));
        const k = context2d(crop);
        k.drawImage(t.glass, -RIM * n, -RIM * n);
        k.globalCompositeOperation = "destination-in";
        for (const [x, y] of [
          [1, 0],
          [0, 1],
        ]) {
          const e = 0.05 / (x ? b - a : d - c);
          const fade = k.createLinearGradient(0, 0, x * crop.width, y * crop.height);
          fade.addColorStop(0, "#0000");
          fade.addColorStop(e, "#000");
          fade.addColorStop(1 - e, "#000");
          fade.addColorStop(1, "#0000");
          k.fillStyle = fade;
          k.fillRect(0, 0, crop.width, crop.height);
        }
        t.crop = crop;
      }
    }
    if (loaded(t.shade)) {
      const R = t.piece.record.R;
      const w = R * 4 * K * this.S;
      const h = w / 2;
      const [canvas, k] = this.sheet(w, h);
      const z = ((2 * R * this.S) / t.shade.naturalWidth) * K;
      k.transform(z, -z / 2, -z, -z / 2, w / 2, h);
      k.drawImage(t.shade, 0, 0);
      t.pool = { canvas, w, h };
    }
  }

  /** How close the camera goes: small pieces are brought nearer than large ones. */
  private closeUp(t: Thing) {
    const [a, b, c, d, rim] = t.piece.record.iso;
    return clamp(
      Math.min((0.5 * this.H) / ((d - c - rim * 2) * this.S), (0.4 * this.W) / ((b - a - rim * 2) * this.S)),
      1.12,
      1.7,
    );
  }

  /** The two pictures of one piece, sharp enough for the closest view, only while it is steel. */
  private wear(t: Thing) {
    if (t.skin || !t.crop) return;
    const [a, b, c, d] = t.piece.record.iso;
    const at = [a, -d, b - a, d - c].map((v) => v * this.S) as Rect;
    t.skin = this.melt.skin(t.crop, at, t.steel, at, t.high, Math.min(this.q * this.closeUp(t), 3));
  }

  /** All clear volumes as one picture, with a map that says which piece every point belongs to and how high it stands. */
  private compose(): boolean {
    if (!this.things.every((t) => t.crop)) return false;
    const { S } = this;
    let [u0, u1, v0, v1] = [9, -9, 9, -9];
    for (const t of this.things) {
      const [a, b, c, d] = t.piece.record.iso;
      const u = across(t.x, t.y);
      const v = upward(t.x, t.y, 0);
      u0 = Math.min(u0, u + a);
      u1 = Math.max(u1, u + b);
      v0 = Math.min(v0, v + c);
      v1 = Math.max(v1, v + d);
    }
    const w = (u1 - u0) * S;
    const h = (v1 - v0) * S;
    const [canvas, k] = this.sheet(w, h);
    const half = 0.5;
    const mw = Math.ceil(w * half);
    const mh = Math.ceil(h * half);
    const map = new Uint8Array(mw * mh * 4);
    for (const t of this.behindFirst()) {
      if (!t.crop) continue;
      const [a, b, c, d] = t.piece.record.iso;
      const x = (across(t.x, t.y) + a - u0) * S;
      const y = (v1 - upward(t.x, t.y, 0) - d) * S;
      const pw = (b - a) * S;
      const ph = (d - c) * S;
      k.drawImage(t.crop, x, y, pw, ph);
      const X = Math.round(x * half);
      const Y = Math.round(y * half);
      const ww = Math.ceil(pw * half);
      const hh = Math.ceil(ph * half);
      const read = (image: CanvasImageSource) => {
        const s = context2d(makeCanvas(ww, hh), { willReadFrequently: true });
        s.drawImage(image, 0, 0, pw * half, ph * half);
        return s.getImageData(0, 0, ww, hh).data;
      };
      const seen = read(t.crop);
      const heights = read(t.high);
      for (let j = 0; j < hh; j++)
        for (let i = 0; i < ww; i++) {
          const s = (j * ww + i) * 4;
          const px = X + i;
          const py = Y + j;
          if (seen[s + 3] < 3 || px < 0 || py < 0 || px >= mw || py >= mh) continue;
          const p = (py * mw + px) * 4;
          map[p] = heights[s];
          map[p + 1] = t.n + 1;
          map[p + 3] = 255;
        }
    }
    this.volumes.load(canvas, map, mw, mh);
    this.composedAt = [u0, v1, w, h];
    return true;
  }

  private behindFirst() {
    return [...this.things].sort((a, b) => b.x + b.y - a.x - a.y);
  }

  /** The floor as one finished picture, as large as the part one can reach. full: with shadows, words and frames. */
  private lay(canvas: HTMLCanvasElement, full: boolean) {
    const { W, H, S, q, pan, Z, TX, TY, limits: L } = this;
    canvas.width = Math.ceil((W + (L.l + L.r) * S) * q);
    canvas.height = Math.ceil((H + (L.d + L.u) * S) * q);
    const k = context2d(canvas, { alpha: false });
    k.setTransform(q, 0, 0, q, 0, 0);
    k.fillStyle = PAPER;
    k.fillRect(0, 0, canvas.width / q, canvas.height / q);
    // For a moment the page is as large as the picture.
    this.Z = 1;
    this.TX = this.TY = 0;
    this.pan = { x: L.cx + (L.r - L.l) / 2, y: L.cy + (L.u - L.d) / 2 };
    this.W = canvas.width / q;
    this.H = canvas.height / q;
    const n = Math.ceil((this.W / S / K / 2 + this.H / S / K) / SQUARE / 5) * 5 + 5;
    const middle = (side: number) => Math.round((this.pan.y / K + (side * this.pan.x) / K / 2) / SQUARE / 5) * 5;
    const [ia, ib] = [middle(1), middle(-1)];
    for (const [step, color] of [
      [1, "#00000010"],
      [5, "#00000026"],
    ] as const) {
      k.beginPath();
      for (let i = -n; i <= n; i += step) {
        if (step === 1 && i % 5 === 0) continue;
        const x = (ia + i) * SQUARE;
        const y = (ib + i) * SQUARE;
        k.moveTo(...this.to(x, (ib - n) * SQUARE, 0));
        k.lineTo(...this.to(x, (ib + n) * SQUARE, 0));
        k.moveTo(...this.to((ia - n) * SQUARE, y, 0));
        k.lineTo(...this.to((ia + n) * SQUARE, y, 0));
      }
      k.strokeStyle = color;
      k.lineWidth = 1;
      k.stroke();
    }
    if (full) this.drawStill(k, 1e9);
    Object.assign(this, { pan, W, H, Z, TX, TY });
    return canvas;
  }

  private slide(picture: HTMLCanvasElement) {
    const { g, q, S, pan, limits: L } = this;
    const x = Math.round((pan.x - L.cx + L.l) * S * q);
    const y = Math.round((L.cy + L.u - pan.y) * S * q);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    if (this.away > 0) {
      g.fillStyle = PAPER;
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      g.globalAlpha = 1 - 0.74 * this.away;
    }
    g.setTransform(this.Z, 0, 0, this.Z, this.TX * q, this.TY * q);
    g.drawImage(picture, -x, -y);
    g.globalAlpha = 1;
    g.setTransform(q, 0, 0, q, 0, 0);
  }

  // ---- the words on the floor: the name along one side of the squares, the sentence along the other

  private script(plan: Plan) {
    const { S, q } = this;
    const P = plan.end;
    const at = { u0: 1e9, u1: -1e9, v0: 1e9, v1: -1e9 };
    for (const [i, j] of [
      [0, 2],
      [1, 3],
      [0, 3],
      [1, 2],
      [4, 6],
      [5, 7],
      [4, 7],
      [5, 6],
    ]) {
      const u = across(P[i], P[j]);
      const v = upward(P[i], P[j], 0);
      at.u0 = Math.min(at.u0, u - 0.1);
      at.u1 = Math.max(at.u1, u + 0.1);
      at.v0 = Math.min(at.v0, v - 0.1);
      at.v1 = Math.max(at.v1, v + 0.1);
    }
    const canvas = makeCanvas(Math.ceil((at.u1 - at.u0) * S * q), Math.ceil((at.v1 - at.v0) * S * q));
    const k = context2d(canvas);
    k.font = `500 100px ${this.env.mono}`;
    k.fillStyle = INK;
    const put = (text: string, [size, x, y]: Vec3, side: number) => {
      const m = (size * S * q) / 100;
      k.setTransform(
        K * m,
        -side * K * 0.5 * m,
        side * K * m,
        K * 0.5 * m,
        (across(x, y) - at.u0) * S * q,
        (at.v1 - upward(x, y, 0)) * S * q,
      );
      k.fillText(text, 0, 0);
    };
    ["Cube", "Object"].forEach((text, i) => put(text, plan.title[i], 1));
    k.globalAlpha = 0.86;
    this.strings.sentence.forEach((text, i) => put(text, plan.sentence[i], -1));
    return { canvas, at, end: P };
  }

  private speak(k: CanvasRenderingContext2D, T: number) {
    if (!this.words) return;
    const { canvas, at, end: P } = this.words;
    const { still } = this.env;
    const a = still ? 1 : clamp((T - this.born - 0.35) / 1.15, 0, 1);
    const b = still ? 1 : clamp((T - this.born - 1.1) / 1.1, 0, 1);
    if (a <= 0) return;
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
    const xe = P[0] + (P[1] - P[0]) * ease(a);
    const ye = P[6] + (P[7] - P[6]) * ease(b);
    const area = (points: Vec2[]) => {
      points.forEach(([x, y], i) => (i ? k.lineTo(...this.to(x, y, 0)) : k.moveTo(...this.to(x, y, 0))));
      k.closePath();
    };
    k.save();
    if (a < 1 || b < 1) {
      k.beginPath();
      area([
        [P[0] - 0.05, P[2]],
        [xe, P[2]],
        [xe, P[3]],
        [P[0] - 0.05, P[3]],
      ]);
      if (b > 0)
        area([
          [P[4], P[6] + 0.05],
          [P[5], P[6] + 0.05],
          [P[5], ye],
          [P[4], ye],
        ]);
      k.clip();
    }
    const { S } = this;
    k.drawImage(
      canvas,
      this.W / 2 + (at.u0 - this.pan.x) * S,
      this.H / 2 - (at.v1 - this.pan.y) * S,
      (at.u1 - at.u0) * S,
      (at.v1 - at.v0) * S,
    );
    k.restore();
    // The edge that writes them.
    const rim = (t: number) => Math.min(1, t * 12, (1 - t) * 9);
    const edge = (p: Vec2, r: Vec2, alpha: number) => {
      k.beginPath();
      k.moveTo(...this.to(...p, 0));
      k.lineTo(...this.to(...r, 0));
      k.strokeStyle = `rgba(11,11,11,${alpha})`;
      k.lineWidth = 1.5;
      k.stroke();
    };
    if (a < 1) edge([xe, P[2]], [xe, P[3]], rim(a));
    if (b > 0 && b < 1) edge([P[4], ye], [P[5], ye], rim(b));
  }

  /** An empty frame for a piece that is still to come. */
  private empty(k: CanvasRenderingContext2D, box: Box, front: number, back: number) {
    const c = this.corners(box, 0, box.Z);
    const lines = (edges: Vec2[], alpha: number) => {
      k.beginPath();
      for (const [i, j] of edges) {
        k.moveTo(...c[i]);
        k.lineTo(...c[j]);
      }
      k.strokeStyle = `rgba(11,11,11,${alpha})`;
      k.stroke();
    };
    k.lineWidth = 1;
    lines([[1, 2], [2, 3], [2, 6]], back); // prettier-ignore
    lines([[0, 1], [0, 3], [0, 4], [1, 5], [3, 7], [4, 5], [5, 6], [6, 7], [7, 4]], front); // prettier-ignore
  }

  /** Shadows, words and empty frames. */
  private drawStill(k: CanvasRenderingContext2D, T: number) {
    for (const t of this.things) {
      if (!t.pool) continue;
      k.globalAlpha = clamp((T - t.born) / 0.7, 0, 1) * 0.64;
      this.pool(k, t);
    }
    k.globalAlpha = 1;
    this.speak(k, T);
    const v = this.env.still ? 1 : clamp((T - this.born - 2.1) / 1.1, 0, 1);
    if (v > 0) for (const f of this.frames) this.empty(k, f, 0.36 * v, 0.15 * v);
  }

  private pool(k: CanvasRenderingContext2D, t: Thing) {
    if (!t.pool) return;
    const { canvas, w, h } = t.pool;
    k.drawImage(canvas, this.sx(t.x, t.y) - w / 2, this.sy(t.x, t.y, 0) - h / 2, w, h);
  }

  size() {
    if (!this.ready) return;
    this.W = this.page.W;
    this.H = this.page.H;
    const { W, H } = this;
    this.q = Math.min(devicePixelRatio || 1, this.cap);
    this.canvas.width = Math.round(W * this.q);
    this.canvas.height = Math.round(H * this.q);
    if (this.m.x < 0) {
      this.m = { x: W / 2, y: H / 2 };
      this.pointer = { ...this.m };
    }
    const { plan } = this;
    this.frames = plan.frames.map(([x, y, a, b, z]) => ({
      x: (x + a / 2) * SQUARE,
      y: (y + b / 2) * SQUARE,
      X: (a * SQUARE) / 2,
      Y: (b * SQUARE) / 2,
      Z: z * SQUARE,
      h: 0,
    }));
    for (const t of this.things) {
      const [x, y] = plan.pieces[t.piece.record.id];
      t.x = x * SQUARE + t.X;
      t.y = y * SQUARE + t.Y;
    }
    const b = this.bounds(plan);
    // On a wide window the first empty frames just look in from the sides.
    this.S = Math.max(
      this.wide ? 74 : 100,
      Math.min(
        W / (b.u1 - b.u0 + (this.wide ? 1.15 : 0.55)),
        (H - (this.wide ? 104 : 170)) / (b.v1 - b.v0 + (this.wide ? 0.34 : 0.12)),
        260,
      ),
    );
    this.things.forEach((t) => this.dress(t));
    this.limits = this.reachable(b);
    this.resetCamera();
    this.composed = -1;
    this.words = this.script(plan);
    this.bare = this.lay(this.bare ?? makeCanvas(), false);
    this.base = null;
    this.made++;
    this.want = this.look();
    this.soft = { ...this.want };
    this.snapPan();
  }

  private resetCamera() {
    this.cam = { z: 1, x: 0, y: 0 };
    this.Z = 1;
    this.TX = this.TY = this.away = 0;
    this.close = this.candidate = -1;
  }

  // ---- moving

  /** Near the edge of the window the floor moves on, to the frames outside. */
  private look() {
    const a = edgeEase((this.pointer.x / this.W) * 2 - 1);
    const b = edgeEase(1 - (this.pointer.y / this.H) * 2);
    const { cx, cy, l, r, d, u } = this.limits;
    return { x: cx + a * (a < 0 ? l : r), y: cy + b * (b < 0 ? d : u) };
  }

  private inside(p: { x: number; y: number }) {
    const { cx, cy, l, r, d, u } = this.limits;
    return { x: clamp(p.x, cx - l, cx + r), y: clamp(p.y, cy - d, cy + u) };
  }

  /** Whole pixels, so that the lines stay sharp. */
  private snapPan() {
    const s = this.S * this.q;
    this.pan = { x: Math.round(this.soft.x * s) / s, y: Math.round(this.soft.y * s) / s };
  }

  /** The camera comes closer around the point under the pointer, so that the pointer never loses the piece. */
  private camera(dt: number, T: number) {
    const { W, H, S, m } = this;
    const { still, fine } = this.env;
    if (this.focus !== this.candidate) {
      this.candidate = this.focus;
      this.since = T;
    }
    const steady = T - this.since > (this.candidate < 0 ? 0.24 : 0.13);
    if ((fine || this.keyed) && this.base && this.candidate !== this.close && steady) {
      this.close = this.candidate;
      if (this.close < 0) this.cam = { z: 1, x: 0, y: 0 };
      else {
        const t = this.things[this.close];
        const z = this.closeUp(t);
        const [a, b, c, d, rim] = t.piece.record.iso;
        const x = this.sx(t.x, t.y);
        const y = this.sy(t.x, t.y, 0);
        const side = this.indexOpen && W > 900 ? 460 : 0;
        const fit = (p: number, l: number, h: number, A: number, B: number) =>
          h - l > B - A ? (A + B) / 2 - (l + h) / 2 : p + Math.max(0, A - l - p) - Math.max(0, h + p - B);
        this.cam = {
          z,
          x: fit(
            m.x - ((m.x - this.TX) / this.Z) * z,
            (x + (a + rim) * S) * z,
            (x + (b - rim) * S) * z,
            84,
            W - side - 44,
          ),
          y: fit(m.y - ((m.y - this.TY) / this.Z) * z, (y - (d - rim) * S) * z, (y - (c + rim) * S) * z, 96, H - 74),
        };
      }
    }
    const goal = this.close >= 0 ? 1 : 0;
    const e = still ? 1 : 1 - Math.exp(-dt * 3.1);
    this.Z = near(this.Z + (this.cam.z - this.Z) * e, this.cam.z, 0.0006);
    this.TX = near(this.TX + (this.cam.x - this.TX) * e, this.cam.x, 0.12);
    this.TY = near(this.TY + (this.cam.y - this.TY) * e, this.cam.y, 0.12);
    this.away = near(this.away + (goal - this.away) * e, goal, 0.004);

    // The others sink into the floor and grow again, the nearest first.
    if (this.close >= 0) this.from = this.close;
    const c = this.things[this.from];
    for (const t of this.things) {
      const up = this.close < 0 || t.n === this.close ? 1 : 0;
      const time = (up ? 0.75 : 0.6) + Math.min(1, Math.hypot(t.x - c.x, t.y - c.y) / 6) * (up ? 0.9 : 0.35);
      if (t.k !== up) t.k = still ? up : clamp(t.k + (up ? dt : -dt) / time, 0, 1);
      t.e = smooth(t.k);
    }
  }

  /** A soft spring: the light is slow to start and slow to arrive. */
  private spring(t: Thing, goal: number, dt: number) {
    if (this.env.still) {
      t.r = goal;
      t.v = 0;
      return;
    }
    const w = goal > t.r ? 2.4 : 3;
    const n = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < n; i++) {
      t.v += ((w * w * (goal - t.r) - 2 * w * t.v) * dt) / n;
      t.r += (t.v * dt) / n;
    }
    if (Math.abs(goal - t.r) < 2.5 && Math.abs(t.v) < 14) {
      t.r = goal;
      t.v = 0;
    }
  }

  /** The measures grow from the front corner once the piece is steel. */
  private growSizes(dt: number) {
    const t = this.focus < 0 ? null : this.things[this.focus];
    const on = !!t && t.r > FULL * 0.34 && this.seen && (this.close === this.focus || !this.env.fine);
    const s = this.sizes;
    if (on && s.thing !== t && s.t < 0.05) {
      s.thing = t;
      s.t = 0;
    }
    if (!s.thing) return;
    const goal = on && s.thing === t ? 1 : 0;
    s.t = this.env.still ? goal : clamp(s.t + (goal ? dt / 1.15 : -dt / 0.45), 0, 1);
    if (!goal && s.t <= 0) s.thing = null;
  }

  private drawSizes() {
    const { thing: o, t } = this.sizes;
    if (!o || t <= 0) return;
    const { size } = o.piece;
    measure(
      this.g,
      this.env.mono,
      (x, y, z) => this.to(o.x + x, o.y + y, z),
      size,
      { near: [-1, -1], left: [-size[0] / 2, size[1] / 2] },
      ISO,
      smooth(t),
      this.wide ? 1 : 0.9,
    );
  }

  // ---- the name beside the piece

  /** The piece with its measures. */
  private surroundings(t: Thing): Vec2[] {
    const c = this.corners(t, 0, t.Z);
    const by = ([x, y]: Vec2, a: number, b: number): Vec2 => [x + a, y + b];
    return hull([
      ...this.outline(t),
      by(c[0], 41, 20),
      by(c[1], 41, 20),
      by(c[0], -41, 20),
      by(c[3], -41, 20),
      by(c[3], -46, 0),
      by(c[7], -46, 0),
    ]);
  }

  /** From where to where an outline reaches between two heights. */
  private band(P: Vec2[], y0: number, y1: number): Vec2 | null {
    let lo = 1e9;
    let hi = -1e9;
    const add = (x: number) => {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    };
    P.forEach(([x, y], i) => {
      const [a, b] = P[(i + 1) % P.length];
      if (y >= y0 && y <= y1) add(x);
      for (const h of [y0, y1]) if (y > h !== b > h) add(x + ((a - x) * (h - y)) / (b - y));
    });
    return hi < lo ? null : [lo, hi];
  }

  /** The place is chosen as if the camera had already arrived. */
  private placeTag(dt: number) {
    const settled = this.focus >= 0 && this.close === this.focus;
    if (!settled || this.tag.close === this.close) {
      const { close } = this.tag;
      this.standTag(dt);
      this.tag.close = settled ? close : -1;
      return;
    }
    const { Z, TX, TY } = this;
    this.Z = this.cam.z;
    this.TX = this.cam.x;
    this.TY = this.cam.y;
    this.tag.i = -1;
    this.standTag(dt);
    this.tag.close = this.close;
    Object.assign(this, { Z, TX, TY });
  }

  /** Right or left of the piece on the line, or above or below it: the freest place, chosen once. */
  private standTag(dt: number) {
    const { W, H, m, focus } = this;
    if (focus < 0) {
      this.tag.i = -1;
      return;
    }
    const t = this.things[focus];
    const { name, dim } = t.piece.record;
    const w = Math.max(dim.length + 3, name.length) * 7.2;
    const c = this.corners(t, 0, t.Z);
    const at = this.band(this.surroundings(t), m.y - 38, m.y + 48);
    if (!at && this.tag.i !== focus) return;
    const beside = (n: number) => c[0][0] + [-w - 12, -w / 2, 12][n % 3];
    const place = (n: number): Vec2 => {
      if (n > 4) return [beside(n - 5), c[6][1] - 58];
      if (n > 1) return [beside(n - 2), c[0][1] + 88];
      return at ? [n ? at[0] - 14 - w : at[1] + 14, m.y] : [this.tag.x, m.y];
    };
    if (this.tag.i === focus) {
      const [x, y] = place(this.tag.at);
      this.tag.x = Math.abs(x - this.tag.x) < 0.5 ? x : this.tag.x + (x - this.tag.x) * (1 - Math.exp(-dt * 12));
      this.tag.y = y;
      return;
    }
    const others = this.things.filter((o) => o !== t).map((o) => this.outline(o));
    const box = (a: number, b: number, x: number, y: number): Vec2[] => [
      [a, b],
      [x, b],
      [x, y],
      [a, y],
    ];
    others.push(box(0, 0, W * 0.17 + 20, 84), box(W - 190, 0, W, 84));
    if (this.words) {
      const P = this.words.end;
      for (const [a, b, d, e] of [P, P.slice(4)]) others.push(box(a, d, b, e).map((q) => this.to(...q, 0)));
    }
    const right = this.indexOpen && W > 900 ? W - 460 : W;
    const cost = (n: number) => {
      const [a, y] = place(n);
      const b = a + w;
      const outside = Math.max(0, 20 - a) + Math.max(0, b - right + 20) + Math.max(0, y + 50 - H) + Math.max(0, 44 - y);
      let sum = (n > 4 ? 16 : n > 1 ? 10 : n * 5) + (n > 1 ? Math.abs(((n - 2) % 3) - 1) * 2 : 0) + outside * 30;
      for (const p of others) {
        const r = this.band(p, y - 40, y + 44);
        if (r) sum += Math.max(0, Math.min(b + 8, r[1]) - Math.max(a - 8, r[0]));
      }
      return sum;
    };
    const costs = [0, 1, 2, 3, 4, 5, 6, 7].map(cost);
    const best = costs.indexOf(Math.min(...costs));
    const [x, y] = place(best);
    this.tag = { ...this.tag, i: focus, at: best, x, y };
  }

  private drawCross() {
    const { cross: g, W, H, m, focus, nearFrame, tag } = this;
    const { fine, mono } = this.env;
    const { q } = this.page;
    g.setTransform(q, 0, 0, q, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!this.seen || !(fine || this.keyed) || this.hide) return;
    const x = Math.round(m.x) + 0.5;
    const y = Math.round(m.y) + 0.5;
    const record = focus >= 0 ? this.things[focus].piece.record : null;
    const named = !!record || nearFrame >= 0;
    const title = named ? `${this.strings.object} ${pad2((record ? focus : this.things.length + nearFrame) + 1)}` : "";
    const [px, py] = this.under(m.x, m.y);
    const lines = record
      ? [record.name, `${record.dim} mm`]
      : [named ? this.strings.soon : `x ${px.toFixed(1)}  y ${py.toFixed(1)} m`];
    const box = named ? 9 : 7;
    const [titleFont, textFont] = [`500 13px ${mono}`, `400 12px ${mono}`];
    g.font = titleFont;
    const tw = title ? g.measureText(title).width + 20 : 0;
    g.font = textFont;
    const w = Math.max(tw, ...lines.map((s) => g.measureText(s).width));
    let left = m.x + w + 36 > W;
    let tx = left ? x - box - 10 : x + box + 10;
    let ty = y;
    if (record && tag.i === focus) {
      left = tag.at === 1;
      tx = Math.round(tag.x) + (left ? w : 0);
      ty = Math.round(tag.y) + 0.5;
    }
    const bx = left ? tx - tw : tx;
    const by = ty - 34;
    crosshair(g, mono, {
      x,
      y,
      W,
      H,
      scale: this.S * this.Z,
      box,
      strong: named,
      clear: named && ty === y ? (left ? [tx - w - 26, tx + 16] : [tx - 16, tx + w + 26]) : undefined,
      gap: named && ty !== y && x > bx - 8 && x < bx + w + 8 ? [by - 8, by + 72] : null,
    });
    g.textAlign = left ? "right" : "left";
    g.textBaseline = "alphabetic";
    // The name waits for the camera.
    if (focus >= 0 && this.close !== focus && this.base) return;
    if (!named) {
      g.fillStyle = DIM;
      g.fillText(lines[0], tx, y + 28);
      return;
    }
    g.fillStyle = INK;
    g.font = titleFont;
    g.fillText(title, left ? tx - 10 : tx + 10, by + 17);
    const sharp = (v: number) => Math.round(v) + 0.5;
    const [l, r, top, foot] = [bx, bx + tw, by, by + 25].map(sharp);
    g.strokeStyle = INK;
    g.lineWidth = 1;
    g.beginPath();
    for (const [side, d] of [
      [l, 5],
      [r, -5],
    ]) {
      g.moveTo(side + d, top);
      g.lineTo(side, top);
      g.lineTo(side, foot);
      g.lineTo(side + d, foot);
    }
    g.stroke();
    g.font = textFont;
    lines.forEach((s, i) => {
      g.fillStyle = i ? DIM : INK;
      g.fillText(s, tx, ty + 19 + i * 17);
    });
  }

  // ---- every frame

  /** Pieces that are steel, wholly or in part. The one looked at lies on top. */
  private steel(top: boolean) {
    const { g, q } = this;
    g.setTransform(q * this.Z, 0, 0, q * this.Z, q * this.TX, q * this.TY);
    for (const t of this.behindFirst()) {
      if (t.r <= 0 || !t.skin || (t.n === this.close || t.n === this.focus) !== top) continue;
      this.melt.paint(g, t.skin, this.sx(t.x, t.y), this.sy(t.x, t.y, 0), t.r, 1, t.grown, TRACE);
    }
    g.setTransform(q, 0, 0, q, 0, 0);
  }

  private findFocus(T: number): number[] {
    const { fine } = this.env;
    const dist = this.things.map((t) => (t.born < T ? reach(this.outline(t), this.m.x, this.m.y) : 1e9));
    if (this.keyed) return dist;
    const was = this.focus;
    this.focus = -1;
    if (!this.seen) return dist;
    let best = 1e9;
    this.things.forEach((t, i) => {
      const d = dist[i];
      if (d > 0 && d >= (fine ? (i === was ? 14 : 6) : 62)) return;
      // The piece in front wins, and the one already found keeps the pointer.
      const v = d <= 0 ? (i === was ? -2e3 : -1e3 + t.x + t.y) : d * (i === was ? 0.8 : 1);
      if (v >= best) return;
      best = v;
      this.focus = i;
    });
    return dist;
  }

  private tick = (t: number) => {
    if (!this.on) {
      this.frame = 0;
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
    if (t - this.last < 7) return;
    const gap = t - this.last;
    const dt = Math.min(0.05, gap / 1000 || 0);
    const T = seconds();
    const { env, g } = this;
    this.last = t;

    // A busy machine gets fewer pixels, not a stutter.
    this.slow = this.slow * 0.95 + Math.min(gap, 120) * 0.05;
    if (this.slow > 30 && this.cap > 1 && T > this.born + 4) {
      this.cap = this.cap > 1.6 ? 1.5 : this.cap > 1.3 ? 1.25 : 1;
      this.slow = 16;
      const { soft, want } = this;
      this.size();
      this.soft = { ...soft };
      this.want = { ...want };
      this.snapPan();
    } else if (this.slow > 45 && this.cap === 1 && T > this.born + 8) this.melt.simple();

    this.m = { ...this.pointer };
    if (env.fine && this.seen && !this.keyed && !this.indexOpen && this.focus < 0 && this.nearFrame < 0 && !this.hide)
      this.want = this.look();
    const e = 1 - Math.exp(-dt * 3);
    this.soft.x += (this.want.x - this.soft.x) * e;
    this.soft.y += (this.want.y - this.soft.y) * e;
    if (Math.abs(this.want.x - this.soft.x) + Math.abs(this.want.y - this.soft.y) < 0.3 / this.S)
      this.soft = { ...this.want };
    this.snapPan();
    if (this.keyed && this.focus >= 0) {
      const [x, y] = this.point(this.focus);
      this.m = { x, y };
    }

    const dist = this.findFocus(T);
    for (const o of this.things) {
      if (!o.crop) continue;
      const d = env.fine && !this.keyed ? dist[o.n] : o.n === this.focus ? 0 : 1e9;
      const goal = this.seen && this.focus === o.n && d < NEAR ? goalOf(d) : 0;
      if (goal > 0 || o.r > 0) this.wear(o);
      else if (o.skin && o.n !== this.focus) {
        this.melt.drop(o.skin);
        o.skin = null;
      }
      if (o.r >= FULL * 0.985 && goal === FULL) {
        o.r = FULL;
        o.v = 0;
      } else this.spring(o, goal, dt);
    }
    this.camera(dt, T);
    this.growSizes(dt);
    const free = this.focus < 0 && this.seen && env.fine && !this.keyed && T > this.born + 3;
    this.nearFrame = free ? this.frames.findIndex((f) => reach(this.outline(f), this.m.x, this.m.y) <= 0) : -1;
    this.frames.forEach((f, i) => {
      const goal = i === this.nearFrame ? 1 : 0;
      f.h = near(f.h + (goal - f.h) * (1 - Math.exp(-dt * 9)), goal, 0.01);
    });
    this.placeTag(dt);

    const { pan, limits: L } = this;
    const gone = Math.max(this.away, clamp(Math.hypot(pan.x - L.cx, pan.y - L.cy) * 4 - 0.25, 0, 1));
    if (Math.abs(gone - this.notesGone) > 0.02 || (gone !== this.notesGone && (gone === 0 || gone === 1))) {
      this.notesGone = gone;
      for (const note of this.notes) note.style.opacity = String(1 - gone);
    }

    const cross = [
      this.m.x,
      this.m.y,
      this.seen,
      this.focus,
      this.close,
      this.nearFrame,
      this.hide,
      this.W,
      this.H,
      Math.round(this.tag.x),
      Math.round(this.tag.y),
      pan.x,
      pan.y,
      this.Z,
      !!this.base,
    ].join();
    if (cross !== this.crossDrawn) {
      this.crossDrawn = cross;
      this.drawCross();
    }

    // Nothing moved: nothing is drawn.
    const now = [
      pan.x.toFixed(4),
      pan.y.toFixed(4),
      this.Z,
      this.TX,
      this.TY,
      this.away,
      this.sizes.t.toFixed(3),
      ...this.frames.map((f) => f.h.toFixed(2)),
      this.W,
      this.H,
      this.q,
      this.made,
    ].join();
    let busy = now !== this.drawn || T < this.born + 3.7;
    for (const o of this.things) {
      const state = `${o.r} ${o.e}`;
      busy ||= state !== o.drawn || (T > o.born && T < o.born + 1.4);
      o.drawn = state;
    }
    this.drawn = now;
    if (!busy) return;
    this.paint(g, T);
  };

  private paint(g: CanvasRenderingContext2D, T: number) {
    const { q, W, H, S, pan } = this;
    if (!this.base) {
      if (T > this.born + 3.6 && this.things.every((t) => t.pool)) {
        this.base = this.lay(makeCanvas(), true);
        this.baseMade = this.made;
        if (this.bare) this.bare.width = this.bare.height = 1;
      }
    } else if (this.baseMade !== this.made) {
      this.lay(this.base, true);
      this.baseMade = this.made;
    }
    if (this.base) this.slide(this.base);
    else if (this.bare) {
      this.slide(this.bare);
      this.drawStill(g, T);
    }
    if (this.composed !== this.made && this.compose()) {
      const late = T - this.born - 0.9;
      // The pictures came late, so the pieces start only now.
      if (!this.lit && late > 0 && !this.env.still) for (const t of this.things) t.born += late;
      this.lit = true;
      this.composed = this.made;
    }
    g.setTransform(q * this.Z, 0, 0, q * this.Z, q * this.TX, q * this.TY);
    for (const t of this.things) {
      const front = t.n === this.close;
      const alpha = (front ? 0.64 * 0.74 * this.away : 0) + 0.4 * clamp(t.r / FULL, 0, 1) * (front ? 1 : t.e);
      if (!t.pool || alpha <= 0) continue;
      g.globalAlpha = Math.min(1, alpha);
      this.pool(g, t);
    }
    g.globalAlpha = 1;
    g.setTransform(q, 0, 0, q, 0, 0);
    for (const f of this.frames) if (f.h > 0) this.empty(g, f, 0.75 * f.h, 0.28 * f.h);
    if (this.composed === this.made) {
      const grown = [1];
      for (const t of this.things) {
        const l = this.env.still ? 1 : clamp((T - t.born) / 1.25, 0, 1);
        t.grown = l < 1 ? smooth(l) : t.e;
        grown[t.n + 1] = t.r > 0 && t.skin ? -1 : t.grown;
      }
      grown[0] = Math.min(...this.things.map((t) => t.grown));
      this.steel(false);
      const [u0, v1, w, h] = this.composedAt;
      const at: Rect = [W / 2 + (u0 - pan.x) * S, H / 2 - (v1 - pan.y) * S, w, h];
      const opening = this.things.some((t) => T < t.born + 1.3);
      this.volumes.draw(g, this.canvas, W, H, [this.Z, this.TX, this.TY], at, grown, opening ? 0 : TRACE);
    }
    this.steel(true);
    this.drawSizes();
  }

  // ---- from outside

  run(on: boolean) {
    this.on = on;
    this.drawn = this.crossDrawn = "";
    if (!on || this.frame || !this.ready) return;
    this.last = 0;
    this.slow = 0;
    for (const t of this.things) if (t.n !== this.focus) t.r = t.v = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  /** The words are cut into the floor, then the pieces come, nearest to the words first. ago: seconds the words are already there. */
  start(ago = 0) {
    this.born = seconds() - ago;
    const { end } = this.plan;
    const from = (t: Thing) => Math.hypot(t.x - (end[0] + end[1]) / 2, t.y - (end[2] + end[3]) / 2);
    if (!this.env.still)
      [...this.things].sort((a, b) => from(a) - from(b)).forEach((t, i) => (t.born = this.born + 0.9 + i * 0.11));
    this.run(true);
  }

  /** Goes to a piece by key or from the list. */
  glide(index: number) {
    if (!this.ready) return;
    const t = this.things[index];
    const side = this.indexOpen && this.W > 900 ? 230 : 0;
    this.focus = index;
    this.keyed = this.seen = true;
    this.pointer = { x: this.W / 2 - side, y: this.H / 2 };
    const { cx, cy } = this.limits;
    this.want = this.inside(
      this.wide && !side ? { x: cx, y: cy } : { x: across(t.x, t.y) + side / this.S, y: upward(t.x, t.y, t.Z / 2) },
    );
  }

  /** Where the middle of a piece is on the page. */
  point(index: number): Vec2 {
    const t = this.things[index];
    return this.to(t.x, t.y, t.Z / 2);
  }

  /** Coming home from a piece. */
  back(index: number): Vec2 {
    if (!this.env.fine) this.glide(index);
    else this.want = { x: this.limits.cx, y: this.limits.cy };
    this.soft = { ...this.want };
    this.snapPan();
    this.resetCamera();
    this.focus = -1;
    // On a phone the piece in the middle is the one looked at.
    if (!this.env.fine) this.keyed = false;
    for (const t of this.things) t.k = t.e = 1;
    return this.point(index);
  }

  private listen(signal: AbortSignal) {
    const { canvas } = this;
    window.addEventListener(
      "pointermove",
      (e) => {
        const target = e.target instanceof Element ? e.target : null;
        if (e.pointerType !== "touch") {
          if (target?.closest("[data-cover]")) return;
          const control = target?.closest("button, a");
          this.seen = true;
          this.hide = !!control && !control.classList.contains("co-touch");
          this.pointer = { x: e.clientX, y: e.clientY };
          this.keyed = false;
          return;
        }
        if (!this.on || !this.held) return;
        const dx = e.clientX - this.held.x;
        const dy = e.clientY - this.held.y;
        this.held = { x: e.clientX, y: e.clientY, d: this.held.d + Math.abs(dx) + Math.abs(dy) };
        this.want = this.inside({ x: this.want.x - (dx / this.S) * 1.25, y: this.want.y + (dy / this.S) * 1.25 });
        this.keyed = false;
      },
      { signal },
    );
    document.documentElement.addEventListener(
      "pointerleave",
      () => {
        if (this.env.fine && !this.keyed) this.seen = false;
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        this.onTouch();
        if (e.pointerType !== "touch") return;
        this.pointer = { x: this.W / 2, y: this.H / 2 };
        this.held = { x: e.clientX, y: e.clientY, d: 0 };
      },
      { signal },
    );
    // The click that follows still has to know how far the finger went.
    const lift = () => setTimeout(() => (this.held = null));
    window.addEventListener("pointerup", lift, { signal });
    window.addEventListener("pointercancel", lift, { signal });
    canvas.addEventListener(
      "click",
      (e) => {
        if (this.held && this.held.d > 10) return;
        const T = seconds();
        const hit = this.things
          .map((t) => ({ t, d: t.born < T ? reach(this.outline(t), e.clientX, e.clientY) : 1e9 }))
          .filter(({ d }) => d < 14)
          .sort((a, b) => a.d - b.d || a.t.x + a.t.y - b.t.x - b.t.y)[0];
        if (hit) this.onOpen(hit.t.n);
      },
      { signal },
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (!this.on || e.altKey || e.metaKey || e.ctrlKey || (e.target !== document.body && e.target !== canvas))
          return;
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        const count = this.things.length;
        if (step) {
          e.preventDefault();
          this.glide(this.focus < 0 && step < 0 ? count - 1 : (this.focus + step + count) % count);
        } else if (e.key === "Enter" && this.focus >= 0) this.onOpen(this.focus);
      },
      { signal },
    );
  }

  dispose() {
    this.on = false;
    cancelAnimationFrame(this.frame);
    for (const t of this.things) for (const image of [t.steel, t.glass, t.shade, t.high]) image.onload = null;
    this.volumes.dispose();
  }
}
