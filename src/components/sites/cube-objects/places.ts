import type { ObjectRecord } from "./objects";

/** Side of a square of the floor, metres. The cages are built from cubes of this size. */
export const CUBE = 0.1;
/** Every fifth line of the floor is stronger. The cages stand on crossings of these. */
export const SQUARE = 0.5;

/** Across and down on the page, metres. */
export type Spot = [number, number];

/**
 * The crossing of strong lines under the near corner of each cage, counted in squares of 50 cm:
 * first to the right and away, then to the left and away.
 */
const PLACES: Record<string, Spot> = {
  "armchair-1": [-2, 5],
  "armchair-2": [-7, 3],
  "coffee-table": [-11, -2],
  "mini-console": [-6, 0],
  "nightstand-1": [-8, -4],
  "nightstand-2": [-2, -10],
  wardrobe: [-1, 2],
  "ping-pong-table": [-5, -8],
  workstation: [1, -8],
  "dining-table": [4, -2],
};

/** The parallel view of the floor: x runs right and away, y left and away, z up. */
export const flat = (x: number, y: number, z = 0): Spot => [
  (x - y) * Math.SQRT1_2,
  -(x + y) * Math.SQRT1_2 * 0.5 - z * 0.8660254,
];

/** The point of the floor under a point of the page. */
export const toFloor = (across: number, down: number): Spot => [
  across * Math.SQRT1_2 - Math.SQRT2 * down,
  -across * Math.SQRT1_2 - Math.SQRT2 * down,
];

/** The cage of a piece, a whole number of cubes, so that its foot lies on the squares of the floor. */
export interface Cage {
  /** Middle of the footprint on the floor. */
  x: number;
  y: number;
  /** Half its width and depth, and its height. */
  X: number;
  Y: number;
  Z: number;
  cubes: [number, number, number];
}

export function cageOf({ id, lo, hi }: ObjectRecord): Cage {
  // A few millimetres over do not ask for another row of cubes.
  const count = (length: number) => Math.ceil(length / CUBE - 0.03);
  const cubes: Cage["cubes"] = [count(hi[0] - lo[0]), count(hi[1] - lo[1]), count(hi[2])];
  const [X, Y, Z] = [(cubes[0] * CUBE) / 2, (cubes[1] * CUBE) / 2, cubes[2] * CUBE];
  const [right, left] = PLACES[id] ?? [0, 0];
  return { x: right * SQUARE + X, y: left * SQUARE + Y, X, Y, Z, cubes };
}

/** The eight corners of a cage from the middle of its foot: near, right, far, left, then the upper four. */
export const cornersOf = ({ X, Y, Z }: Cage): Spot[] =>
  [0, Z].flatMap((z) => [flat(-X, -Y, z), flat(X, -Y, z), flat(X, Y, z), flat(-X, Y, z)]);

/** The outline of a cage on the page. */
export const outlineOf = (corners: Spot[]) => [0, 1, 5, 6, 7, 3].map((i) => corners[i]);

/** The part of the page that all cages take up together: left, right, top, bottom. */
export function boundsOf(cages: Cage[]) {
  const spots = cages.flatMap((c) => cornersOf(c).map(([u, v]) => [u + flat(c.x, c.y)[0], v + flat(c.x, c.y)[1]]));
  const [across, down] = [spots.map((p) => p[0]), spots.map((p) => p[1])];
  return { left: Math.min(...across), right: Math.max(...across), top: Math.min(...down), bottom: Math.max(...down) };
}

/** The floor's lines at a distance, in metres of the page; `but` leaves out every so many of them. */
export function lattice(size: number, but = 0): string {
  // Far enough for the widest and the tallest page, wherever the floor has moved.
  const [wide, high] = [9, 8];
  const step = size * Math.SQRT2;
  const last = Math.floor((wide + 2 * high) / step);
  let d = "";
  for (let i = -last; i <= last; i++) {
    if (but && i % but === 0) continue;
    const x = Number((i * step - 2 * high).toFixed(4));
    d += `M${x} ${-high}l${4 * high} ${2 * high}M${-x} ${-high}l${-4 * high} ${2 * high}`;
  }
  return d;
}
