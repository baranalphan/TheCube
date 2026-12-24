import { boundsOf, CUBE, cornersOf, flat, outlineOf, SQUARE, toFloor, type Cage, type Spot } from "../places";
import { Storm } from "./storm";
import { clamp, prefersStill, type Point } from "./util";

/** What the crosshair says about a piece. */
export interface Tag {
  title: string;
  lines: string[];
}

/** How fast the crosshair and the floor follow, per second. */
const AIM = 16;
const PAN = 5;
/** Time the plane takes through a cage, up and down, ms; as in cube.css. */
const RISE = 870;
const FALL = 450;
/** Seconds between two bolts while nothing else happens. */
const PAUSE: Point = [0.3, 0.75];
/** By then every piece is lit, whether its bolt has come or not. Seconds. */
const LIT = 3.2;
const DRAG = 1.25;
/** Room the words beside the crosshair need, px. */
const TAG = 215;

interface Piece {
  el: HTMLElement;
  link: HTMLAnchorElement;
  flash: HTMLElement;
  cage: Cage;
  tag: Tag;
  /** Middle of the foot, and the outline around it, metres of the page. */
  at: Spot;
  outline: Spot[];
  timer: number;
  hit: number;
  called: number;
}

const inside = (outline: Spot[], x: number, y: number) => {
  let within = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[i];
    const [c, d] = outline[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) within = !within;
  }
  return within;
};

const seconds = () => performance.now() / 1000;

/**
 * The floor of the first page. The floor and the pieces are finished layers that only slide; what
 * is drawn live is the lightning and the glow of the lines around the crosshair, on one canvas
 * between them. The loop rests when nothing moves, when the tab is hidden and on other pages.
 */
export class Field {
  private readonly pieces: Piece[];
  private readonly layers: HTMLElement[];
  private readonly canvas: HTMLCanvasElement;
  private readonly c: CanvasRenderingContext2D | null;
  private readonly aimEl: HTMLElement;
  private readonly tagEl: HTMLElement;
  private readonly still = prefersStill();
  private readonly mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  private readonly storm = new Storm((i) => this.hit(i));
  private readonly listeners = new AbortController();
  private readonly bounds;
  private W = 0;
  private H = 0;
  /** CSS pixels per metre. */
  private S = 1;
  /** Device pixels per CSS pixel on the canvas; falls when frames come late. */
  private density = 1;
  private pace = 16;
  /** The point of the floor in the middle of the page, metres, and where it is going. */
  private pan: Spot;
  private want: Spot;
  /** The crosshair, and the place it is going to, px. */
  private aim: Point = [-1, -1];
  private goal: Point = [-1, -1];
  private focus = -1;
  /** The crosshair was sent to a piece by the keyboard or the index, not by the pointer. */
  private sent = false;
  private finger: { x: number; y: number; far: number } | null = null;
  private frame = 0;
  private last = 0;
  private timer = 0;
  private running = false;
  /** While the index is open the floor stays where the index sends it. */
  private pinned = false;

  constructor(
    private readonly section: HTMLElement,
    cages: Cage[],
    tags: Tag[],
  ) {
    const find = <T extends Element>(selector: string, root: ParentNode = section) => {
      const el = root.querySelector<T>(selector);
      if (!el) throw new Error(`${selector} is missing`);
      return el;
    };
    this.layers = [find<HTMLElement>(".co-ground"), find<HTMLElement>(".co-things")];
    this.canvas = find<HTMLCanvasElement>(".co-storm");
    this.c = this.canvas.getContext("2d");
    this.aimEl = find<HTMLElement>(".co-aim");
    this.tagEl = find<HTMLElement>(".co-aim-tag");
    this.pieces = cages.map((cage, i) => {
      const el = find<HTMLElement>(`.co-thing:nth-child(${i + 1})`);
      const at = flat(cage.x, cage.y);
      return {
        el,
        link: find<HTMLAnchorElement>("a", el),
        flash: find<HTMLElement>(".co-flash", el),
        cage,
        tag: tags[i],
        at,
        outline: outlineOf(cornersOf(cage)).map(([u, v]): Spot => [u + at[0], v + at[1]]),
        timer: 0,
        hit: -9,
        called: -9,
      };
    });
    this.bounds = boundsOf(cages);
    this.pan = [(this.bounds.left + this.bounds.right) / 2, (this.bounds.top + this.bounds.bottom) / 2];
    this.want = [...this.pan];
    section.toggleAttribute("data-aim", this.mouse);
    this.listen();
  }

  dispose() {
    this.stop();
    this.listeners.abort();
    for (const p of this.pieces) {
      clearTimeout(p.timer);
      p.el.classList.remove("is-on", "is-moving", "is-born");
    }
  }

  // ---- coming and going

  /** Opens the page in the dark: the first piece is lit, and lightning leaves it for the others, nearest first. */
  open() {
    this.start();
    if (this.still || document.hidden) {
      this.light();
      return;
    }
    const [first, ...rest] = this.pieces;
    first.el.classList.add("is-born");
    const { x, y, X, Y } = first.cage;
    const away = (p: Piece) => Math.hypot(p.cage.x - x, p.cage.y - y);
    const now = seconds();
    rest
      .sort((a, b) => away(a) - away(b))
      .forEach((p, i) => {
        const side = () => (Math.random() < 0.5 ? -1 : 1);
        this.storm.strike(this.pieces.indexOf(p), p.cage, now + 0.25 + i * 0.16, [x + side() * X, y + side() * Y]);
      });
    if (this.mouse) {
      this.goal = this.toPage(flat(x, y, 0.45));
      this.aim = [...this.goal];
      this.sent = true;
      this.setFocus(0);
    } else {
      this.glide(0);
      this.pan = [...this.want];
    }
    this.next(LIT * 1000);
    this.wake();
  }

  /** Back from a piece, which gets the crosshair unless a mouse has it. */
  back(index: number) {
    this.start();
    this.light();
    if (index >= 0 && !this.mouse) {
      this.glide(index);
      this.pan = [...this.want];
    }
    this.next(600);
    this.wake();
  }

  private start() {
    this.running = true;
    this.measure();
  }

  stop() {
    this.running = false;
    this.storm.clear();
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.finger = null;
  }

  private light() {
    for (const p of this.pieces) p.el.classList.add("is-born");
  }

  /** Holds the floor for the index, or gives it back to the pointer. */
  set pin(on: boolean) {
    this.pinned = on;
    if (!on) this.wake();
  }

  /** Brings a piece under the crosshair, in the middle of the page. */
  glide(index: number) {
    const { cage } = this.pieces[index];
    this.want = flat(cage.x, cage.y, cage.Z / 2);
    this.goal = [this.W / 2, this.H / 2];
    this.sent = true;
    this.setFocus(index);
    this.wake();
  }

  /** The corners of a cage on the page, where the prism of the next page starts. */
  corners(index: number): Point[] {
    const { cage, at } = this.pieces[index];
    return cornersOf(cage).map(([u, v]) => this.toPage([u + at[0], v + at[1]]));
  }

  private toPage = ([u, v]: Spot): Point => [
    this.W / 2 + (u - this.pan[0]) * this.S,
    this.H / 2 + (v - this.pan[1]) * this.S,
  ];

  private measure() {
    this.W = this.section.clientWidth;
    this.H = this.section.clientHeight;
    const lines = this.section.querySelector(".co-lattice");
    this.S = lines?.getBoundingClientRect().width || 1;
    if (this.aim[0] < 0 || !this.mouse) {
      this.goal = [this.W / 2, this.H / 2];
      this.aim = [...this.goal];
    }
    this.fitCanvas();
  }

  private fitCanvas() {
    this.density = Math.min(window.devicePixelRatio || 1, 1.5);
    if (this.pace > 24) this.density = Math.min(this.density, 1);
    this.canvas.width = Math.round(this.W * this.density);
    this.canvas.height = Math.round(this.H * this.density);
  }

  // ---- movement

  private wake() {
    if (this.frame || !this.running || document.hidden) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (t: number) => {
    this.frame = 0;
    const gap = this.last ? t - this.last : 16;
    const dt = Math.min(0.05, gap / 1000);
    if (this.last && gap < 200) {
      this.pace = this.pace * 0.95 + gap * 0.05;
      if (this.pace > 24 && this.density > 1) this.fitCanvas();
    }
    this.last = t;
    const { aim, goal, pan, want } = this;

    if (this.mouse && !this.sent && !this.pinned) this.lean();
    const ease = (v: Point, to: Point, rate: number, near: number) => {
      const f = 1 - Math.exp(-dt * rate);
      let moving = false;
      for (const i of [0, 1]) {
        const left = to[i] - v[i];
        if (Math.abs(left) < near) v[i] = to[i];
        else {
          v[i] += left * f;
          moving = true;
        }
      }
      return moving;
    };
    const aiming = ease(aim, goal, AIM, 0.2);
    const sliding = ease(pan, want, PAN, 0.2 / this.S);

    if (!this.sent) this.setFocus(this.under(aim));
    const [x, y] = this.toPage([0, 0]);
    for (const layer of this.layers) layer.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
    this.aimEl.style.transform = `translate3d(${Math.round(aim[0])}px,${Math.round(aim[1])}px,0)`;
    this.say();
    this.paint();
    if (aiming || sliding || this.storm.active) this.frame = requestAnimationFrame(this.tick);
  };

  /** The floor leans toward the crosshair, so that every corner of it stays in reach. */
  private lean() {
    const { bounds, goal, W, H, S } = this;
    const across = Math.max(0.25, (bounds.right - bounds.left) / 2 + 0.5 - W / 2 / S);
    const down = Math.max(0.2, (bounds.bottom - bounds.top) / 2 + 0.7 - H / 2 / S);
    this.want = [
      (bounds.left + bounds.right) / 2 + ((goal[0] / W) * 2 - 1) * across,
      (bounds.top + bounds.bottom) / 2 + ((goal[1] / H) * 2 - 1) * down,
    ];
  }

  /** The nearest cage under a point of the page. */
  private under([x, y]: Point) {
    const u = (x - this.W / 2) / this.S + this.pan[0];
    const v = (y - this.H / 2) / this.S + this.pan[1];
    let found = -1;
    let depth = Infinity;
    this.pieces.forEach(({ cage, outline }, i) => {
      if (cage.x + cage.y < depth && inside(outline, u, v)) {
        depth = cage.x + cage.y;
        found = i;
      }
    });
    return found;
  }

  // ---- the piece under the crosshair

  private setFocus(index: number) {
    if (index === this.focus) return;
    const turn = (i: number, on: boolean) => {
      if (i < 0) return;
      const p = this.pieces[i];
      p.el.classList.add("is-moving");
      p.el.classList.toggle("is-on", on);
      if (on) p.el.classList.add("is-born");
      clearTimeout(p.timer);
      p.timer = window.setTimeout(() => p.el.classList.remove("is-moving"), on ? RISE : FALL);
    };
    turn(this.focus, false);
    turn(index, true);
    this.focus = index;
    this.aimEl.classList.toggle("is-near", index >= 0);
    if (index < 0 || this.still) return;
    // It draws the lightning.
    const p = this.pieces[index];
    const now = seconds();
    if (now - p.called < 1.2) return;
    p.called = now;
    this.storm.strike(index, p.cage, now);
    this.storm.strike(index, p.cage, now + 0.08);
  }

  /** The words beside the crosshair. */
  private say() {
    const { focus, tagEl, aim } = this;
    let text: string[];
    if (focus >= 0) {
      const { title, lines } = this.pieces[focus].tag;
      text = [title, ...lines];
    } else {
      const [u, v] = [(aim[0] - this.W / 2) / this.S + this.pan[0], (aim[1] - this.H / 2) / this.S + this.pan[1]];
      const [x, y] = toFloor(u, v);
      text = ["", `x ${x.toFixed(1)}  y ${y.toFixed(1)} m`];
    }
    tagEl.querySelectorAll("p").forEach((line, i) => {
      if (line.textContent !== (text[i] ?? "")) line.textContent = text[i] ?? "";
    });
    const room = this.W - aim[0];
    this.aimEl.classList.toggle("is-left", room < TAG && aim[0] > room);
  }

  // ---- lightning

  private hit(index: number) {
    const p = this.pieces[index];
    p.el.classList.add("is-born");
    p.hit = seconds();
    // A jump to full light that dies away like exp(-3.6 t).
    p.flash.animate(
      [0, 0.12, 0.28, 0.5, 0.8, 1.2].map((t, i, all) => ({
        offset: t / all[all.length - 1],
        opacity: i === all.length - 1 ? 0 : Math.exp(-t * 3.6),
      })),
      1200,
    );
  }

  /** The next bolt, at a piece that was not struck just now; often it comes from a neighbour. */
  private next(delay = 1000 * (PAUSE[0] + Math.random() * (PAUSE[1] - PAUSE[0]))) {
    clearTimeout(this.timer);
    if (this.still || !this.running) return;
    this.timer = window.setTimeout(() => {
      if (document.hidden) return;
      const now = seconds();
      this.light();
      const free = this.pieces.filter((p, i) => i !== this.focus && now - p.hit > 1.5);
      const p = free[Math.floor(Math.random() * free.length)];
      if (p) {
        const from = this.pieces[Math.floor(Math.random() * this.pieces.length)].cage;
        const near = from !== p.cage && Math.hypot(from.x - p.cage.x, from.y - p.cage.y) < 4.5;
        const side = () => (Math.random() < 0.5 ? -1 : 1);
        const start: Point | undefined =
          near && Math.random() < 0.6 ? [from.x + side() * from.X, from.y + side() * from.Y] : undefined;
        this.storm.strike(this.pieces.indexOf(p), p.cage, now, start);
        this.wake();
      }
      this.next();
    }, delay);
  }

  /** The canvas: the lines of the floor wake up round the crosshair, and the bolts run over them. */
  private paint() {
    const { c, S, W, H, density } = this;
    if (!c) return;
    c.setTransform(density, 0, 0, density, 0, 0);
    c.clearRect(0, 0, W, H);
    this.glow(c, CUBE, S * 2.1, 0.2);
    this.glow(c, SQUARE, S * 3, 0.3);
    this.storm.draw(c, seconds(), ([x, y, z]) => this.toPage(flat(x, y, z)));
  }

  private glow(c: CanvasRenderingContext2D, size: number, r: number, light: number) {
    const { S, aim } = this;
    const [ox, oy] = this.toPage([0, 0]);
    // The lines run down to the right and down to the left, half as steep as wide.
    const step = size * Math.SQRT2 * S;
    c.beginPath();
    for (const way of [-1, 1]) {
      const key = aim[0] - ox + way * 2 * (aim[1] - oy);
      const reach = r * 2.236;
      for (let i = Math.ceil((key - reach) / step); i * step <= key + reach; i++) {
        // Half the length of the line within the circle.
        const off = (i * step - key) / 2.236;
        const half = Math.sqrt(Math.max(0, r * r - off * off)) / 2.236;
        const mx = aim[0] + off / 2.236;
        const my = aim[1] + (way * 2 * off) / 2.236;
        c.moveTo(mx - 2 * half, my + way * half);
        c.lineTo(mx + 2 * half, my - way * half);
      }
    }
    const fade = c.createRadialGradient(aim[0], aim[1], 0, aim[0], aim[1], r);
    for (const [at, share] of [[0, 1], [0.4, 0.5], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${light * share})`);
    c.strokeStyle = fade;
    c.lineWidth = 1;
    c.stroke();
  }

  // ---- hands

  private listen() {
    const { section } = this;
    const { signal } = this.listeners;
    window.addEventListener("resize", () => {
      if (!this.running) return;
      this.measure();
      this.wake();
    }, { signal });
    document.addEventListener("visibilitychange", () => {
      if (!this.running) return;
      if (document.hidden) {
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.storm.clear();
        this.light();
      } else {
        this.next();
        this.wake();
      }
    }, { signal });
    window.addEventListener("pointermove", (e) => {
      if (!this.running) return;
      if (e.pointerType !== "touch") {
        if (!this.mouse || this.pinned) return;
        this.goal = [e.clientX, e.clientY];
        this.sent = false;
        this.wake();
        return;
      }
      const { finger, bounds } = this;
      if (!finger) return;
      const [dx, dy] = [e.clientX - finger.x, e.clientY - finger.y];
      this.finger = { x: e.clientX, y: e.clientY, far: finger.far + Math.hypot(dx, dy) };
      this.want = [
        clamp(this.want[0] - (dx / this.S) * DRAG, bounds.left, bounds.right),
        clamp(this.want[1] - (dy / this.S) * DRAG, bounds.top, bounds.bottom),
      ];
      this.sent = false;
      this.wake();
    }, { signal, passive: true });
    section.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") this.finger = { x: e.clientX, y: e.clientY, far: 0 };
    }, { signal, passive: true });
    // A finger that moved the floor did not mean the piece below it.
    section.addEventListener("click", (e) => {
      if (this.finger && this.finger.far > 10) {
        e.preventDefault();
        e.stopPropagation();
      }
      this.finger = null;
    }, { signal, capture: true });
    section.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    section.addEventListener("focusin", (e) => {
      const index = this.pieces.findIndex((p) => p.link === e.target);
      if (this.running && index >= 0 && this.pieces[index].link.matches(":focus-visible")) this.glide(index);
    }, { signal });
    window.addEventListener("keydown", (e) => {
      const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!delta || !this.running || this.pinned || e.altKey || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      const count = this.pieces.length;
      this.pieces[(Math.max(this.focus, delta > 0 ? -1 : 0) + delta + count) % count].link.focus({ preventScroll: true });
    }, { signal });
  }
}
