import { clamp, INK, type Vec2, type Vec3 } from "./util";

/** Puts a point of the room, in metres, on the screen. */
export type Project = (x: number, y: number, z: number) => number[];

/** How a camera sees a footprint: its nearest corner, and the one furthest left, where the height is measured. */
export interface Sight {
  near: Vec2;
  left: Vec2;
}

export function sight(to: Project, size: Vec3): Sight {
  const corners: Vec2[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const p = corners.map(([a, b]) => to((a * size[0]) / 2, (b * size[1]) / 2, 0));
  const i = p.reduce((m, q, j) => (q[1] > p[m][1] ? j : m), 0);
  const l = [(i + 1) % 4, (i + 3) % 4].sort((a, b) => p[a][0] - p[b][0])[0];
  return { near: corners[i], left: [(corners[l][0] * size[0]) / 2, (corners[l][1] * size[1]) / 2] };
}

const HALF = Math.SQRT1_2;
const LINE = "rgba(11,11,11,.72)";
const add = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const distance = (a: number[], b: number[]) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** zero: where it starts, along and out: its directions, drawn: how much of the full length is there. */
function one(
  k: CanvasRenderingContext2D,
  mono: string,
  to: Project,
  zero: Vec3,
  along: Vec3,
  out: Vec3,
  drawn: number,
  full: number,
  z: number,
  upright = false,
) {
  if (drawn <= 0) return;
  const at = (l: number, s: number) => to(...add(add(zero, along, l), out, s));
  const perMetre = distance(at(0, 0), at(0, 0.1)) * 10 || 1;
  const px = (v: number) => v / perMetre;
  const off = px(27 * z);
  const segment = (a: number[], b: number[]) => {
    k.moveTo(a[0], a[1]);
    k.lineTo(b[0], b[1]);
  };
  const a = at(0, off);
  const b = at(drawn, off);
  const n = distance(a, b) || 1;
  const x = (b[0] - a[0]) / n;
  const y = (b[1] - a[1]) / n;
  const over = 6 * z;
  k.strokeStyle = LINE;
  k.lineWidth = 0.7;
  k.beginPath();
  segment(at(0, px(7)), at(0, off + px(7)));
  segment(at(drawn, px(7)), at(drawn, off + px(7)));
  segment([a[0] - x * over, a[1] - y * over], [b[0] + x * over, b[1] + y * over]);
  k.stroke();

  // The ends: a short stroke at 45 degrees to the line, the steeper of the two.
  let slant = [(x + y) * HALF, (y - x) * HALF];
  const other = [(x - y) * HALF, (y + x) * HALF];
  const steep = (v: number[]) => Math.abs(v[1]) * 4 + Math.abs(v[0] - v[1]);
  if (steep(other) > steep(slant) + 0.01) slant = other;
  const s = 5 * z * Math.min(1, n / 40);
  k.strokeStyle = INK;
  k.lineWidth = 1.05;
  k.beginPath();
  for (const e of [a, b])
    segment([e[0] - slant[0] * s, e[1] - slant[1] * s], [e[0] + slant[0] * s, e[1] + slant[1] * s]);
  k.stroke();

  // The number stands above its line, in the plane of the drawing.
  const visible = clamp((drawn / full - 0.45) / 0.5, 0, 1);
  if (visible <= 0) return;
  const h = off + px(5 * z) * (upright ? 1 : -1);
  const p = [...at(drawn / 2, h)];
  const e = at(drawn / 2 + 0.01, h);
  const g = at(drawn / 2, h + (upright ? -0.01 : 0.01));
  const lx = distance(p, e) || 1;
  const ly = distance(p, g) || 1;
  let ex = [(e[0] - p[0]) / lx, (e[1] - p[1]) / lx];
  let ey = [(g[0] - p[0]) / ly, (g[1] - p[1]) / ly];
  if (ex[0] * ey[1] - ex[1] * ey[0] < 0) ex = [-ex[0], -ex[1]];
  if (ex[0] * ey[1] - ex[1] * ey[0] < 0.74) {
    // A flat view would squash it, so there it stands upright, clear of the piece.
    const l = at(drawn / 2, off);
    ey = [-ex[1], ex[0]];
    const drop = (upright ? -5 : 14) * z;
    p[0] = l[0] + ey[0] * drop;
    p[1] = l[1] + ey[1] * drop;
  }
  k.save();
  k.transform(ex[0], ex[1], ey[0], ey[1], p[0], p[1]);
  k.font = `400 ${(12 * z).toFixed(1)}px ${mono}`;
  k.textAlign = "center";
  k.textBaseline = "alphabetic";
  k.globalAlpha *= visible;
  k.fillStyle = "rgba(11,11,11,.86)";
  k.fillText(String(Math.round(full * 1000)), 0, 0);
  k.restore();
}

/**
 * Sizes as on an architect's drawing: hairlines with short slanted strokes at the ends. They work in
 * any camera, because they are only given a way to put a point on the screen. grown: 0 to 1.
 */
export function measure(
  k: CanvasRenderingContext2D,
  mono: string,
  to: Project,
  size: Vec3,
  { near: [a, b], left }: Sight,
  out: Vec3,
  grown: number,
  z = 1,
) {
  if (grown < 0.03) return;
  const corner: Vec3 = [(a * size[0]) / 2, (b * size[1]) / 2, 0];
  k.save();
  k.globalAlpha = clamp((grown - 0.03) * 7, 0, 1);
  one(k, mono, to, corner, [-a, 0, 0], [0, b, 0], size[0] * grown, size[0], z);
  one(k, mono, to, corner, [0, -b, 0], [a, 0, 0], size[1] * grown, size[1], z);
  one(k, mono, to, [...left, 0], [0, 0, 1], out, size[2] * grown, size[2], z, true);
  k.restore();
}
