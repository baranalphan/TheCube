import type { ObjectRecord } from "./objects";

/** Side of a square of the floor, metres. */
export const SQUARE = 0.5;

/**
 * Where the pieces stand on the floor of the line-up: the crossing of the floor's lines that takes
 * the near corner of the piece's box, so that both its near sides run along the lines. Counted in
 * half squares, across from the middle of the page and down from its top; both are even or both odd.
 */
interface Place {
  wide: [number, number];
  /** On phones and tablets held upright. */
  narrow: [number, number];
}

const PLACES: Record<string, Place> = {
  "armchair-1": { wide: [-6, 12], narrow: [-2, 14] },
  "armchair-2": { wide: [0, 14], narrow: [2, 14] },
  "coffee-table": { wide: [6, 12], narrow: [-2, 22] },
  "mini-console": { wide: [-7, 21], narrow: [1, 23] },
  "nightstand-1": { wide: [-3, 21], narrow: [-3, 31] },
  "nightstand-2": { wide: [1, 21], narrow: [-3, 41] },
  wardrobe: { wide: [4, 30], narrow: [0, 46] },
  "ping-pong-table": { wide: [-2, 38], narrow: [1, 63] },
  workstation: { wide: [5, 41], narrow: [-3, 75] },
  "dining-table": { wide: [0, 46], narrow: [1, 87] },
};

/** Size of the floor, metres as they appear on the page. */
export const FLOOR = { wide: { across: 5.9, down: 8.9 }, narrow: { across: 3.15, down: 16.3 } };

/** Metres across and down for one half square, in the parallel view of the line-up. */
const ACROSS = SQUARE * Math.SQRT1_2;
const DOWN = ACROSS / 2;

/** A point of a piece in the parallel view, metres from the middle of its footprint; down is positive. */
export const flat = (x: number, y: number, z: number): [number, number] => [
  (x - y) * Math.SQRT1_2,
  -(x + y) * Math.SQRT1_2 * 0.5 - z * 0.8660254,
];

/** Place of the middle of a piece's footprint on the page, metres from the top middle of the floor. */
export function placeOf(o: ObjectRecord) {
  const { wide, narrow } = PLACES[o.id] ?? { wide: [0, 0], narrow: [0, 0] };
  const [u, v] = flat(o.lo[0], o.lo[1], 0);
  const middle = ([across, down]: [number, number]) => [across * ACROSS - u, down * DOWN - v] as const;
  return { wide: middle(wide), narrow: middle(narrow) };
}

/** The floor's lines at a distance, in metres of the page; `but` leaves out every so many of them. */
export function lattice(size: number, but = 0): string {
  // Far enough for the widest page and the longest floor.
  const half = 7;
  const down = Math.ceil(Math.max(FLOOR.wide.down, FLOOR.narrow.down));
  const step = size * Math.SQRT2;
  let d = "";
  for (let i = Math.ceil((-half - 2 * down) / step); i * step <= half; i++) {
    if (but && i % but === 0) continue;
    const x = Number((i * step).toFixed(4));
    d += `M${x} 0l${2 * down} ${down}M${-x} 0l${-2 * down} ${down}`;
  }
  return d;
}

/** A point of the page, metres from the top middle of the floor, along the two directions of the squares. */
export const toFloor = (across: number, down: number): [number, number] => [
  Math.SQRT2 * down + across * Math.SQRT1_2,
  Math.SQRT2 * down - across * Math.SQRT1_2,
];

export const fromFloor = (x: number, y: number): [number, number] => [(x - y) * Math.SQRT1_2, ((x + y) * Math.SQRT1_2) / 2];
