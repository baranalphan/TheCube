import type { ObjectRecord } from "../objects";
import { Floor, type FloorStrings } from "./floor";
import { Melt } from "./melt";
import { ObjectPage, type Page, type PageEvents } from "./object-page";
import { makePiece } from "./piece";
import { context2d, makeCanvas, readEnv, sleep, type Vec2 } from "./util";

export interface StageEvents extends PageEvents {
  onOpen(index: number): void;
  /** The visitor turned back to the floor beside the list. */
  onFloorTouch(): void;
}

export interface StageElements {
  /** Takes the canvases. */
  host: HTMLElement;
  /** Takes the pointer on the page of a piece. */
  button: HTMLElement;
  /** Small texts at the foot of the first page, which step back with the floor. */
  notes: HTMLElement[];
  photosWidth(): number;
}

/** The floor with all pieces and the page of each piece, and the way between them. */
export class Stage {
  private env = readEnv();
  private page: Page = { W: 0, H: 0, q: 1 };
  /** Most canvas pixels per CSS pixel this machine can take. */
  private most = 2;
  private melt = new Melt();
  private crossCanvas = makeCanvas();
  private sweep = makeCanvas();
  private floor: Floor;
  private object: ObjectPage;
  private mode: "none" | "floor" | "object" = "none";
  private moves: Animation[] = [];
  private held = false;
  private abort = new AbortController();
  private resizing = 0;

  constructor(
    elements: StageElements,
    objects: ObjectRecord[],
    strings: FloorStrings & { floor: string },
    events: StageEvents,
  ) {
    const { signal } = this.abort;
    const pieces = objects.map(makePiece);
    const cross = context2d(this.crossCanvas);
    this.object = new ObjectPage(
      pieces,
      this.env,
      this.page,
      this.melt,
      elements.button,
      cross,
      elements.photosWidth,
      () => this.fewerPixels(),
      events,
      signal,
    );
    this.floor = new Floor(
      pieces,
      this.env,
      this.page,
      this.melt,
      cross,
      elements.notes,
      strings,
      events.onOpen,
      events.onFloorTouch,
      signal,
    );

    const { ground, solidCanvas, body } = this.object;
    ground.className = "co-ground";
    body.className = "co-pieces";
    this.crossCanvas.className = "co-cross";
    this.sweep.className = "co-sweep";
    this.sweep.hidden = true;
    for (const canvas of [ground, solidCanvas, body, this.crossCanvas, this.sweep])
      canvas.setAttribute("aria-hidden", "true");
    const { canvas } = this.floor;
    canvas.className = "co-floor";
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", strings.floor);
    elements.host.replaceChildren(ground, solidCanvas, body, canvas, this.sweep, this.crossCanvas);
    this.arrange();
    this.size();
    window.addEventListener(
      "resize",
      () => {
        cancelAnimationFrame(this.resizing);
        this.resizing = requestAnimationFrame(() => this.size());
      },
      { signal },
    );
  }

  private arrange() {
    this.floor.canvas.hidden = this.mode !== "floor";
    for (const canvas of this.pageCanvases) canvas.hidden = this.mode !== "object";
  }

  private get pageCanvases() {
    return [this.object.ground, this.object.body, this.object.solidCanvas];
  }

  private size() {
    const { page } = this;
    page.W = innerWidth;
    page.H = innerHeight;
    page.q = Math.min(devicePixelRatio || 1, this.most);
    this.crossCanvas.width = Math.round(page.W * page.q);
    this.crossCanvas.height = Math.round(page.H * page.q);
    this.stopMoves();
    this.sweep.hidden = true;
    this.held = false;
    this.floor.size();
    this.object.size();
  }

  private fewerPixels() {
    if (this.most <= 1.3 || this.page.q <= 1.25) return false;
    this.most = 1.25;
    this.size();
    return true;
  }

  // ---- between the first page and a piece: one step closer, and back again one step away

  private stopMoves() {
    this.moves.forEach((a) => a.cancel());
    this.moves = [];
  }

  /** Keeps the page as it is now, to leave over the next one. */
  private snap() {
    if (this.env.still || this.mode === "none") return;
    const { W, H, q } = this.page;
    const scale = Math.min(q, 1.5);
    this.stopMoves();
    this.sweep.width = Math.round(W * scale);
    this.sweep.height = Math.round(H * scale);
    const k = context2d(this.sweep);
    const { ground, solidCanvas, body, three } = this.object;
    if (three) this.object.paint3d();
    const pictures = this.mode === "floor" ? [this.floor.canvas] : three ? [ground, solidCanvas, body] : [ground, body];
    for (const canvas of pictures) k.drawImage(canvas, 0, 0, this.sweep.width, this.sweep.height);
    this.sweep.hidden = false;
    this.held = true;
  }

  /** around: the point that stays in place. */
  private pass(canvases: HTMLCanvasElement[], leave: string, enter: string, around: Vec2) {
    if (this.env.still || !this.held) return;
    this.held = false;
    const origin = around.map((v) => `${Math.round(v)}px`).join(" ");
    this.sweep.style.transformOrigin = origin;
    const out = this.sweep.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: leave, opacity: 0 },
      ],
      { duration: 420, easing: "cubic-bezier(.5,0,.75,.6)", fill: "forwards" },
    );
    out.onfinish = () => {
      this.sweep.hidden = true;
      out.cancel();
    };
    this.moves = [
      out,
      ...canvases.map((canvas) => {
        canvas.style.transformOrigin = origin;
        return canvas.animate(
          [
            { transform: enter, opacity: 0 },
            { opacity: 1, offset: 0.62 },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: 760,
            delay: 120,
            easing: "cubic-bezier(.16,.72,.2,1)",
            fill: "backwards",
          },
        );
      }),
    ];
  }

  // ---- from outside

  show(index: number) {
    if (this.mode !== "floor") {
      this.mode = "object";
      this.arrange();
      this.object.show(index);
      return;
    }
    const around = this.floor.point(index);
    this.snap();
    this.mode = "object";
    this.arrange();
    this.floor.run(false);
    this.object.show(index, () => this.pass(this.pageCanvases, "scale(1.32)", "scale(.93)", around));
  }

  showFloor() {
    if (this.mode === "floor") return;
    const last = this.mode === "object" ? this.object.at : -1;
    this.snap();
    this.object.leave();
    this.mode = "floor";
    this.arrange();
    if (!this.floor.ready) {
      void this.open(last);
      return;
    }
    this.arrive(last);
  }

  private arrive(last: number) {
    const around = this.floor.back(last);
    this.floor.run(true);
    this.floor.canvas.focus({ preventScroll: true });
    this.pass([this.floor.canvas], "scale(.9)", "scale(1.1)", around);
  }

  /** The first time on the floor: with the opening, or at once when one comes from a piece. */
  private async open(last: number) {
    const { signal } = this.abort;
    this.floor.prepare();
    const { fonts } = document;
    const letters = `Cube Object ğıİş`;
    await Promise.race([
      Promise.allSettled([
        fonts.load(`500 40px ${this.env.mono}`, letters),
        fonts.load(`400 13px ${this.env.mono}`, letters),
      ]),
      sleep(1500),
    ]);
    if (signal.aborted) return;
    this.floor.size();
    if (this.mode !== "floor") {
      // Left again in the meantime: all is there when the visitor comes back.
      this.floor.start(60);
      this.floor.run(false);
      return;
    }
    if (last < 0) {
      this.floor.start();
      return;
    }
    this.floor.start(60);
    this.arrive(last);
  }

  /** The list of pieces points at one of them. */
  glide(index: number) {
    if (this.mode === "floor") this.floor.glide(index);
  }

  set indexOpen(open: boolean) {
    this.floor.indexOpen = open;
  }

  open3d() {
    this.object.open3d();
  }

  close3d() {
    this.object.close3d();
  }

  toggleDrawer() {
    this.object.toggleDrawer();
  }

  dispose() {
    this.abort.abort();
    cancelAnimationFrame(this.resizing);
    this.stopMoves();
    this.object.dispose();
    this.floor.dispose();
    this.melt.dispose();
  }
}
