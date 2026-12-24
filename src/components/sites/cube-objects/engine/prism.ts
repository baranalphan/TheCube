import { clamp, type Point } from "./util";

const DURATION = 560;
const STEPS = 16;
/** The upper corners trail the lower ones by this share of the move. */
const TRAIL = 0.22;

/** Corners 0–3 stand on the floor (near, right, far, left), 4–7 above them. */
const EDGES: Point[] = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2);

/** Transform that lays a 100 px bar from one corner to the next; `near` keeps it from spinning round. */
function bar(corners: Point[], edge: number, near: number | null): { transform: string; angle: number } {
  const [p, q] = EDGES[edge].map((i) => corners[i]);
  const x = q[0] - p[0];
  const y = q[1] - p[1];
  let angle = Math.atan2(y, x);
  if (near !== null) angle -= Math.round((angle - near) / Math.PI / 2) * Math.PI * 2;
  const move = `translate(${p[0].toFixed(2)}px,${(p[1] - 3.5).toFixed(2)}px)`;
  return { transform: `${move} rotate(${angle.toFixed(5)}rad) scaleX(${(Math.hypot(x, y) / 100).toFixed(4)})`, angle };
}

/**
 * The frame around a piece: twelve thin lines. A whole move is worked out once and handed to the
 * browser, which plays it without this script.
 */
export class Prism {
  readonly el = document.createElement("div");
  private readonly bars: HTMLElement[];
  private moves: Animation[] = [];
  private from: Point[] | null = null;
  private to: Point[] | null = null;
  private start = -Infinity;
  private trail = TRAIL;

  constructor(private readonly still: boolean) {
    this.el.className = "co-prism";
    this.bars = EDGES.map(() => this.el.appendChild(document.createElement("i")));
  }

  set bright(on: boolean) {
    this.el.classList.toggle("is-bright", on);
  }

  /** Stands at once in the given corners, without becoming the place a later move starts from. */
  draw(corners: Point[]) {
    for (const move of this.moves) move.cancel();
    this.moves = [];
    this.bars.forEach((e, i) => {
      e.style.transform = bar(corners, i, null).transform;
    });
  }

  stand(corners: Point[]) {
    this.to = corners;
    this.start = -Infinity;
    this.draw(corners);
  }

  /** Moves to new corners: from `origin`, or from wherever the prism is now, or up from the floor. */
  morph(goal: Point[], origin?: Point[]) {
    this.trail = origin ? 0 : TRAIL;
    if (origin) {
      this.to = origin;
      this.start = -Infinity;
    }
    const progress = (performance.now() - this.start) / DURATION;
    if (!this.to) this.from = [...goal.slice(0, 4), ...goal.slice(0, 4)];
    else this.from = progress < 1 ? this.between(progress) : this.to;
    this.to = goal;
    if (this.still) {
      this.draw(goal);
      return;
    }
    this.start = performance.now();
    const steps = Array.from({ length: STEPS + 1 }, (_, i) => this.between(i / STEPS));
    this.draw(goal);
    this.moves = this.bars.map((e, i) => {
      let angle: number | null = null;
      const frames = steps.map((corners) => {
        const b = bar(corners, i, angle);
        angle = b.angle;
        return { transform: b.transform };
      });
      return e.animate(frames, { duration: DURATION });
    });
  }

  private between(progress: number): Point[] {
    const { from, to, trail } = this;
    if (!from || !to) return [];
    return to.map((c, i): Point => {
      const e = ease(clamp(progress * (1 + trail) - (i > 3 ? trail : 0), 0, 1));
      return [from[i][0] + (c[0] - from[i][0]) * e, from[i][1] + (c[1] - from[i][1]) * e];
    });
  }
}
