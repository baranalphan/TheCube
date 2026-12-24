import type { Cage } from "../places";
import { CUBE } from "../places";
import { clamp, type Point } from "./util";

type Place = [number, number, number];

/** Metres a second, and the shortest time a bolt takes. */
const SPEED = 5.2;
const SHORTEST = 0.35;

interface Bolt {
  path: Place[];
  /** Where a fork leaves the path, and its own way. */
  forks: { at: number; path: Place[] }[];
  length: number;
  start: number;
  time: number;
  target: number;
  arrived: boolean;
}

const between = (a: number, b: number) => a + Math.random() * (b - a);
const either = <T,>(...list: T[]) => list[Math.floor(Math.random() * list.length)];
const snap = (v: number) => Math.round(v / CUBE) * CUBE;

const lengthOf = (path: Place[]) =>
  path.reduce((sum, p, i) => (i ? sum + Math.hypot(...p.map((v, k) => v - path[i - 1][k])) : 0), 0);

/** A way along the lines of the floor that turns only at crossings, and climbs one post of the cage. */
function route({ x, y, X, Y, Z }: Cage, from?: Point) {
  const [cx, cy] = either<Point>([-1, -1], [1, -1], [-1, 1]);
  const end: Point = [x + cx * X, y + cy * Y];
  const start = from ?? [
    end[0] + cx * between(1.2, 3) + between(-0.6, 0.6),
    end[1] + cy * between(0.8, 2.6) + between(-0.6, 0.6),
  ];
  const path: Place[] = [[end[0] + snap(start[0] - end[0]), end[1] + snap(start[1] - end[1]), 0]];
  const steps = 2 + Math.floor(Math.random() * 3);
  let along = Math.random() < 0.5;
  for (let i = 0; i < steps; i++) {
    const [px, py] = path[path.length - 1];
    const left = i === steps - 1 ? 0 : 1 - between(0.25, 0.7);
    path.push(along ? [end[0] + snap((px - end[0]) * left), py, 0] : [px, end[1] + snap((py - end[1]) * left), 0]);
    along = !along;
  }
  const last = path[path.length - 1];
  if (Math.abs(last[0] - end[0]) > 0.01) path.push([end[0], last[1], 0]);
  path.push([...end, 0], [...end, Z]);

  const forks: Bolt["forks"] = [];
  for (let i = 1; i < path.length - 2; i++) {
    if (Math.random() > 0.75) continue;
    const [px, py] = path[i];
    const [bx, by] = path[i - 1];
    const side = either(-1, 1);
    const reach = snap(between(0.3, 0.9));
    const hook = snap(between(0.1, 0.4)) * side;
    // It goes straight on where the path turns, then hooks to one side.
    const tip: Place =
      px === bx ? [px, py + (Math.sign(py - by) || side) * reach, 0] : [px + (Math.sign(px - bx) || side) * reach, py, 0];
    forks.push({
      at: lengthOf(path.slice(0, i + 1)),
      path: [path[i], tip, px === bx ? [tip[0] + hook, tip[1], 0] : [tip[0], tip[1] + hook, 0]],
    });
  }
  return { path, forks };
}

/**
 * One flash on its way: whole strokes of shrinking length laid over each other, so it is bright in
 * the middle and fades at both ends, never dotted. `middle` and `tail` are shares of the path.
 */
function draw(c: CanvasRenderingContext2D, path: Point[], middle: number, tail: number, light: number, width: number, aura: number) {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  }
  const whole = lengths[lengths.length - 1];
  if (whole < 4) return;
  const spot = (at: number): Point => {
    let i = 1;
    while (i < lengths.length - 1 && lengths[i] < at) i++;
    const f = (at - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f];
  };
  for (let s = 1; s <= 6; s++) {
    const a = clamp(middle - (tail * s) / 12, 0, 1) * whole;
    const b = clamp(middle + (tail * s) / 12, 0, 1) * whole;
    if (b - a < 1) continue;
    c.beginPath();
    c.moveTo(...spot(a));
    path.forEach((p, i) => {
      if (lengths[i] > a && lengths[i] < b) c.lineTo(...p);
    });
    c.lineTo(...spot(b));
    c.globalAlpha = Math.min(1, light * 0.19);
    c.lineWidth = width;
    c.stroke();
    // The glow around it, on every other stroke.
    if (s % 2) continue;
    for (let q = 1; q <= aura; q++) {
      c.globalAlpha = Math.min(1, (light * 0.06) / q ** 1.4);
      c.lineWidth = width * (1.5 + q * 3.4);
      c.stroke();
    }
  }
}

/** Lightning on the floor. It runs along the squares and strikes the pieces. */
export class Storm {
  private bolts: Bolt[] = [];

  constructor(private readonly onHit: (target: number) => void) {}

  get active() {
    return this.bolts.length > 0;
  }

  /** Sends a bolt to a cage, from a point of the floor or from anywhere before it. Times are seconds. */
  strike(target: number, cage: Cage, now: number, from?: Point) {
    const { path, forks } = route(cage, from);
    const length = lengthOf(path);
    this.bolts.push({ path, forks, length, start: now, time: Math.max(SHORTEST, length / SPEED), target, arrived: false });
  }

  clear() {
    this.bolts = [];
  }

  draw(c: CanvasRenderingContext2D, now: number, to: (p: Place) => Point) {
    c.globalCompositeOperation = "lighter";
    c.lineJoin = "round";
    c.strokeStyle = "#fff";
    for (const bolt of this.bolts) {
      const p = (now - bolt.start) / bolt.time;
      if (p < 0) continue;
      draw(c, bolt.path.map(to), p, Math.min(0.75, 1.5 / bolt.length), 1.6, 1.5, 4);
      for (const { at, path } of bolt.forks) {
        const q = (p - at / bolt.length) / 0.3;
        if (q > -0.2 && q < 1.3) draw(c, path.map(to), q, 0.9, 0.75, 1.2, 2);
      }
      if (p < 0.94 || bolt.arrived) continue;
      bolt.arrived = true;
      this.onHit(bolt.target);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    this.bolts = this.bolts.filter((bolt) => now - bolt.start < bolt.time * 1.4);
  }
}
