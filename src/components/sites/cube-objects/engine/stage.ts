import type { ObjectRecord } from "../objects";
import { ASSETS } from "../site";
import { Floor } from "./floor";
import { Prism } from "./prism";
import { clamp, prefersStill, sleep, type Point } from "./util";
import { View3d } from "./view3d";

const LIGHT_FRAMES = 5;
/** Distance over which the cut fades in and out at the sides of the photo, px. */
const EDGE = 70;
/** Far left of everything: the cut is away. */
const AWAY = -1e4;
const FOLLOW = 48;
const SWEEP = 5;
/** Width of the panel at the right, and the page width from which the scene makes room for it. */
const PANEL = 440;
const PANEL_ASIDE = 1000;

/** A piece with its pictures and its place on the page. */
export interface Piece extends ObjectRecord {
  /** CSS pixels per pixel of the studio render, and where that render's corner lies. */
  k: number;
  left: number;
  top: number;
  /** Left and right side of the photo on the page. */
  x0: number;
  x1: number;
  cage: Point[];
  el: HTMLDivElement;
  steel: HTMLImageElement;
  steelReady: Promise<void> | null;
  photo: HTMLImageElement | null;
  photoReady: Promise<void> | null;
  photoSeen: boolean;
  light: HTMLImageElement[];
  lightReady: Promise<void> | null;
  lit: boolean;
  lastFlash: number;
}

export interface StageEvents {
  onStep(delta: number): void;
  onWhole(whole: boolean): void;
  onView3d(state: "closed" | "loading" | "open" | "failed"): void;
}

/** The eight corners of a piece in the line-up, whose picture starts at (left, top) with `s` px per metre. */
export function lineupCage(o: ObjectRecord, s: number, left: number, top: number): Point[] {
  const [u0, , , v1] = o.iso;
  const [X, Y, Z] = o.hi;
  const at = (x: number, y: number, z: number): Point => [
    left + ((x - y) * Math.SQRT1_2 - u0) * s,
    top + (v1 - (x + y) * Math.SQRT1_2 * 0.5 - z * 0.8660254) * s,
  ];
  return [0, Z].flatMap((z) => [at(-X, -Y, z), at(X, -Y, z), at(X, Y, z), at(-X, Y, z)]);
}

/**
 * The page of one piece. Nothing here is drawn while you look at it: every piece is a finished
 * picture, and the browser only fades pictures and moves twelve thin lines. Keep it that way,
 * animate `transform` and `opacity` only.
 */
export class Stage {
  W = 0;
  H = 0;
  readonly still = prefersStill();
  readonly prism = new Prism(this.still);
  readonly pieces: Piece[];
  private readonly floor = new Floor();
  private readonly view: View3d;
  private readonly win = document.createElement("div");
  private readonly back = document.createElement("div");
  private readonly line = document.createElement("div");
  private readonly listeners = new AbortController();
  /** Width the piece has to itself; less than W while a panel stands beside it. */
  room = 0;
  private at = -1;
  /** The next piece opens in 3D too, until 3D is closed on purpose. */
  private stay3d = false;
  private panelOpen = false;
  private visit = 0;
  private calm = this.still;
  private busyMoves = 0;
  private timer = 0;
  private resizing = 0;
  /** The cut: where it is, where it goes and how fast it follows. */
  private cutX = AWAY;
  private goal = AWAY;
  private rate = FOLLOW;
  private frame = 0;
  private lastFrame = 0;
  private down: { x: number; y: number } | null = null;
  private held = 0;
  private pointer = "";
  private over = false;

  constructor(
    private readonly scene: HTMLElement,
    private readonly button: HTMLElement,
    records: ObjectRecord[],
    private readonly events: StageEvents,
  ) {
    const pictures = document.createElement("div");
    pictures.className = "co-pictures";
    this.win.className = "co-win";
    this.back.className = "co-back";
    this.line.className = "co-cut";
    this.win.append(this.back);
    this.pieces = records.map((o) => {
      const el = document.createElement("div");
      el.className = "co-piece";
      const steel = new Image();
      steel.alt = "";
      steel.className = "co-steel";
      el.append(steel);
      pictures.append(el);
      return {
        ...o,
        k: 1, left: 0, top: 0, x0: 0, x1: 0, cage: [],
        el, steel, steelReady: null,
        photo: null, photoReady: null, photoSeen: false,
        light: [], lightReady: null, lit: false, lastFlash: 0,
      };
    });
    this.view = new View3d(this, button, (state) => {
      scene.classList.toggle("is-3d", state === "open");
      button.classList.toggle("is-3d", state === "open");
      if (state === "failed") this.stay3d = false;
      events.onView3d(state === "closed" && this.stay3d ? "loading" : state);
    });
    scene.append(this.floor.el, pictures, this.prism.el, this.win, this.line, this.view.canvas, this.view.dims);
    this.measure();
    this.listen();
  }

  dispose() {
    this.visit++;
    this.listeners.abort();
    this.view.dispose();
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.resizing);
    this.scene.replaceChildren();
  }

  get current(): Piece | undefined {
    return this.pieces[this.at];
  }

  // ---- moving on

  /** Shows a piece. `origin` is where its prism starts, when it comes out of the line-up. */
  show(index: number, origin?: Point[]) {
    if (index === this.at) return;
    const o = this.pieces[index];
    this.view.close();
    const visit = ++this.visit;
    this.clear();
    this.at = index;
    const count = this.pieces.length;
    const before = this.pieces[(index + count - 1) % count];
    const after = this.pieces[(index + 1) % count];
    const stays = () => visit === this.visit;
    this.layFloor();
    this.floor.on = true;
    this.prism.bright = true;
    this.prism.morph(o.cage, origin);
    if (!this.still) this.watch();
    // A piece only appears once its own picture is ready; until then its prism stands empty.
    void Promise.all([this.loadSteel(o), sleep(this.still ? 0 : 300)]).then(async () => {
      if (!stays()) return;
      o.el.classList.add("is-on");
      this.prism.bright = false;
      o.lastFlash = performance.now();
      if (this.stay3d) setTimeout(() => stays() && this.stay3d && this.view.show(), 260);
      await this.loadLight(o);
      if (!stays()) return;
      this.flash(o);
      this.keepFlashing();
      // Then the neighbours, and at last every other drawing.
      await this.loadPhoto(o);
      for (const piece of [after, before]) if (stays()) await this.loadSteel(piece);
      if (stays()) await this.loadLight(after);
      for (const piece of this.pieces) if (stays()) await this.loadSteel(piece);
    });
  }

  /** Back to the page with every piece. */
  leave() {
    this.close3d();
    this.visit++;
    this.clear();
    this.at = -1;
    this.prism.bright = false;
    this.floor.on = false;
    clearTimeout(this.timer);
  }

  private clear() {
    const old = this.current;
    this.dropCut();
    if (!old) return;
    old.el.classList.remove("is-on");
    for (const e of old.light) for (const a of e.getAnimations()) a.cancel();
  }

  // ---- 3D

  open3d() {
    if (!this.current) return;
    this.dropCut();
    this.stay3d = true;
    void this.view.show();
  }

  close3d() {
    this.stay3d = false;
    this.view.close();
    this.events.onView3d("closed");
  }

  set person(on: boolean) {
    this.view.person = on;
  }

  /** Slides the scene aside for a panel at the right, where the page is wide enough for both. */
  set panel(open: boolean) {
    this.panelOpen = open;
    this.makeRoom();
    this.view.refit();
  }

  private makeRoom() {
    const width = this.panelOpen && this.W >= PANEL_ASIDE ? PANEL : 0;
    this.room = this.W - width;
    this.scene.style.transform = width ? `translate3d(${-width / 2}px,0,0)` : "";
  }

  /** The squares below the piece, and the scale of the rulers (rulers.tsx) at its middle. */
  private layFloor() {
    const o = this.current;
    if (!o) return;
    const { across, up } = this.floor.lay(o, o);
    const root = this.scene.closest<HTMLElement>(".co-root");
    root?.style.setProperty("--across", `${across.toFixed(2)}px`);
    root?.style.setProperty("--up", `${up.toFixed(2)}px`);
  }

  // ---- where a piece stands. Every studio picture has its own camera, so prism, drawing and photo share it.

  private measure() {
    this.W = this.scene.clientWidth;
    this.H = this.scene.clientHeight;
    this.makeRoom();
    for (const o of this.pieces) this.place(o);
  }

  private place(o: Piece) {
    const { W, H } = this;
    const [x0, y0, x1, y1] = o.box;
    const [X, Y, Z] = o.hi;
    const small = W < 700;
    const big = Math.max(X - o.lo[0], Y - o.lo[1], Z);
    const fit = Math.min((W * (small ? 0.8 : 0.6)) / (x1 - x0), (H - (small ? 330 : 250)) / (y1 - y0));
    const k = fit * clamp((big / 1.5) ** 0.22, 0.8, 1);
    o.k = k;
    o.left = W / 2 - ((x0 + x1) / 2) * k;
    o.top = (small ? (H - 110) / 2 : (H - 60) / 2) - ((y0 + y1) / 2) * k;
    // The corners in fixed roles, so one prism turns into another without twisting.
    const M = o.m;
    const e = 0.035;
    const foot = [
      [o.lo[0] - e, o.lo[1] - e],
      [X + e, o.lo[1] - e],
      [X + e, Y + e],
      [o.lo[0] - e, Y + e],
    ];
    o.cage = [Math.max(0, o.lo[2]), Z + e].flatMap((z) =>
      cornerRoles(o).map((i): Point => {
        const [x, y] = foot[i];
        const w = M[8] * x + M[9] * y + M[10] * z + M[11];
        return [
          o.left + ((M[0] * x + M[1] * y + M[2] * z + M[3]) / w) * k,
          o.top + ((M[4] * x + M[5] * y + M[6] * z + M[7]) / w) * k,
        ];
      }),
    );
    this.lay(o.el, o, o.crop);
    o.steel.sizes = `${Math.round(o.crop[2] * k)}px`;
    o.x0 = o.left + o.pc[0] * k;
    o.x1 = o.x0 + o.pc[2] * k;
    if (o.photo) this.layPhoto(o, o.photo);
  }

  private lay(e: HTMLElement, o: Piece, [x, y, w, h]: number[]) {
    e.style.left = `${o.left + x * o.k}px`;
    e.style.top = `${o.top + y * o.k}px`;
    e.style.width = `${w * o.k}px`;
    e.style.height = `${h * o.k}px`;
  }

  private layPhoto(o: Piece, photo: HTMLImageElement) {
    photo.sizes = `${Math.round(o.pc[2] * o.k)}px`;
    this.lay(photo, o, o.pc);
  }

  private resize() {
    this.measure();
    const o = this.current;
    if (!o) return;
    this.layFloor();
    this.prism.stand(o.cage);
    this.view.refit();
    if (this.cutX <= AWAY) return;
    this.cutX = this.goal = this.cutX < this.W / 2 ? o.x0 - 1 : o.x1 + 1;
    this.putCut();
  }

  // ---- pictures

  private loadSteel(o: Piece): Promise<void> {
    if (o.steelReady) return o.steelReady;
    const { steel } = o;
    steel.srcset = `${ASSETS}/steel/${o.id}-s.webp 800w, ${ASSETS}/steel/${o.id}.webp 1500w`;
    steel.src = `${ASSETS}/steel/${o.id}.webp`;
    o.steelReady = steel.decode().catch(async () => {
      if (steel.complete && steel.naturalWidth) return;
      await sleep(1500);
      if (this.listeners.signal.aborted) return;
      o.steelReady = null;
      steel.removeAttribute("src");
      steel.removeAttribute("srcset");
      return this.loadSteel(o);
    });
    return o.steelReady;
  }

  private loadPhoto(o: Piece): Promise<void> {
    if (o.photoReady) return o.photoReady;
    const photo = new Image();
    photo.alt = "";
    photo.style.opacity = "0";
    photo.srcset = `${ASSETS}/photo/${o.id}-s.webp ${o.pw[0]}w, ${ASSETS}/photo/${o.id}.webp ${o.pw[1]}w`;
    this.layPhoto(o, photo);
    photo.src = `${ASSETS}/photo/${o.id}.webp`;
    this.back.append(photo);
    o.photo = photo;
    o.photoReady = photo.decode().then(
      () => {
        o.photoSeen = true;
      },
      () => {
        o.photo = o.photoReady = null;
        photo.remove();
      },
    );
    return o.photoReady;
  }

  // ---- light that climbs the lines of the drawing: five ready pictures, shown one after the other

  private loadLight(o: Piece): Promise<void> {
    if (o.lightReady) return o.lightReady;
    if (this.calm) return Promise.resolve();
    o.light = Array.from({ length: LIGHT_FRAMES }, (_, i) => {
      const e = new Image();
      e.alt = "";
      e.src = `${ASSETS}/light/${o.id}-${i}.webp`;
      o.el.append(e);
      return e;
    });
    o.lightReady = Promise.all(o.light.map((e) => e.decode())).then(
      () => {
        o.lit = true;
      },
      () => undefined,
    );
    return o.lightReady;
  }

  private flash(o: Piece) {
    if (this.calm || o !== this.current || !o.lit || this.cutX > o.x0 || this.view.open || document.hidden) return;
    o.lastFlash = performance.now();
    o.light.forEach((e, i) =>
      e.animate([{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], {
        duration: 360,
        delay: i * 115,
        easing: "ease-out",
      }),
    );
  }

  private keepFlashing() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      const o = this.current;
      if (o && performance.now() - o.lastFlash > 4000) this.flash(o);
      this.keepFlashing();
    }, 7000);
  }

  /** On a busy or slow machine, leave out the light and keep the plain change. */
  private watch() {
    const start = performance.now();
    let last = start;
    let late = 0;
    const look = () => {
      const now = performance.now();
      if (now - last > 70) late++;
      last = now;
      if (now - start < 900) {
        requestAnimationFrame(look);
        return;
      }
      this.busyMoves = late > 3 ? this.busyMoves + 1 : 0;
      if (this.busyMoves > 1) this.calm = true;
    };
    requestAnimationFrame(look);
  }

  // ---- the cut: a line that follows the pointer. Left of it the dark studio of the photo, right of it
  // the drawing on its floor. Two boxes slide against each other, so the photo stands still while its edge moves.

  private putCut() {
    const o = this.current;
    if (!o?.photo) return;
    const { W } = this;
    const x = Math.round(clamp(this.cutX, -W, 2 * W));
    const fadeIn = clamp((x - o.x0) / EDGE, 0, 1);
    const fadeOut = clamp((o.x1 - x) / EDGE, 0, 1);
    // Behind the last bit of the photo the studio takes the rest of the page as well.
    const edge = Math.round(x + (W - Math.min(x, W)) * (1 - fadeOut) ** 3);
    this.win.style.transform = `translate3d(${edge - W}px,0,0)`;
    this.back.style.transform = `translate3d(${W - edge}px,0,0)`;
    this.line.style.transform = `translate3d(${x - 60}px,0,0)`;
    o.photo.style.opacity = "1";
    this.win.style.opacity = String(fadeIn);
    this.line.style.opacity = String(Math.min(fadeIn, fadeOut));
  }

  private glide = (t: number) => {
    this.frame = 0;
    if (!this.current?.photoSeen || this.goal <= AWAY) return;
    const dt = Math.min(0.05, (t - this.lastFrame) / 1000 || 0.016);
    const d = this.goal - this.cutX;
    this.lastFrame = t;
    this.cutX = Math.abs(d) < 0.6 ? this.goal : this.cutX + d * (this.still ? 1 : 1 - Math.exp(-dt * this.rate));
    this.putCut();
    if (this.cutX !== this.goal) this.frame = requestAnimationFrame(this.glide);
  };

  private moveCut(x: number, rate: number) {
    const o = this.current;
    if (!o) return;
    this.goal = x;
    this.rate = rate;
    if (!o.photoSeen) {
      void this.loadPhoto(o).then(() => {
        if (this.current === o && o.photoSeen && this.goal > AWAY && !this.frame) this.moveCut(this.goal, this.rate);
      });
      return;
    }
    this.cutX = clamp(this.cutX, o.x0 - 1, o.x1 + 1);
    if (this.frame) return;
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.glide);
  }

  private dropCut() {
    this.goal = this.cutX = AWAY;
    this.line.style.opacity = "0";
    this.win.style.opacity = "0";
    this.events.onWhole(false);
    const photo = this.current?.photo;
    if (photo) photo.style.opacity = "0";
  }

  /** Runs the cut all the way across, for a tap or the Enter key. */
  private sweep() {
    const o = this.current;
    if (!o) return;
    const whole = this.cutX < (o.x0 + o.x1) / 2;
    this.events.onWhole(whole);
    this.moveCut(whole ? o.x1 + 1 : o.x0 - 1, SWEEP);
  }

  // ---- pointer

  private listen() {
    const { button } = this;
    const { signal } = this.listeners;
    window.addEventListener(
      "resize",
      () => {
        cancelAnimationFrame(this.resizing);
        this.resizing = requestAnimationFrame(() => this.resize());
      },
      { signal },
    );
    button.addEventListener(
      "pointerdown",
      (e) => {
        this.pointer = e.pointerType;
        this.down = { x: e.clientX, y: e.clientY };
        this.held = 0;
        if (this.view.open) this.hover(false);
      },
      { signal },
    );
    button.addEventListener(
      "pointermove",
      (e) => {
        if (this.down) this.held = Math.max(this.held, Math.abs(e.clientX - this.down.x));
        const o = this.current;
        if (!o || this.view.open || e.pointerType === "touch") return;
        const x = e.clientX + (this.W - this.room) / 2;
        this.moveCut(clamp(x, o.x0 - 1, o.x1 + 1), FOLLOW);
        this.hover(x > o.x0 && x < o.x1);
      },
      { signal },
    );
    button.addEventListener(
      "pointerup",
      (e) => {
        const { down } = this;
        this.down = null;
        if (this.view.open || !down || e.pointerType !== "touch") return;
        const x = e.clientX - down.x;
        if (Math.abs(x) > 50 && Math.abs(x) > 1.4 * Math.abs(e.clientY - down.y)) this.events.onStep(x < 0 ? 1 : -1);
      },
      { signal },
    );
    button.addEventListener("pointercancel", () => (this.down = null), { signal });
    button.addEventListener(
      "click",
      (e) => {
        const dragged = this.held > 12;
        this.held = 0;
        // With a mouse the cut already follows the pointer; a click of the keyboard has no detail.
        if (!this.view.open && !dragged && (e.detail === 0 || this.pointer === "touch")) this.sweep();
      },
      { signal },
    );
  }

  private hover(over: boolean) {
    if (over === this.over) return;
    this.over = over;
    this.button.classList.toggle("is-over", over);
  }
}

/** Which corner of the footprint is near, right, far and left, by the side turned to the camera. */
export const cornerRoles = (o: ObjectRecord) => (o.side === "l" ? [0, 1, 2, 3] : [1, 2, 3, 0]);
