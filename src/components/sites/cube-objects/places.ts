/** Side of a square of the floor, metres. */
export const SQUARE = 0.5;

/**
 * Where the pieces stand on the floor of the line-up, counted in half squares: across from the
 * middle of the page, and down from its top. Both are even or both are odd, so that the middle of
 * every piece lies on a crossing of the floor's lines.
 */
interface Place {
  wide: [number, number];
  /** On phones and tablets held upright. */
  narrow: [number, number];
}

const PLACES: Record<string, Place> = {
  "armchair-1": { wide: [-6, 10], narrow: [-2, 12] },
  "armchair-2": { wide: [0, 12], narrow: [2, 12] },
  "coffee-table": { wide: [6, 10], narrow: [-2, 22] },
  "mini-console": { wide: [-6, 18], narrow: [2, 22] },
  "nightstand-1": { wide: [-2, 20], narrow: [-3, 31] },
  "nightstand-2": { wide: [1, 19], narrow: [-3, 41] },
  wardrobe: { wide: [6, 26], narrow: [2, 40] },
  "ping-pong-table": { wide: [-4, 32], narrow: [0, 56] },
  workstation: { wide: [6, 38], narrow: [-2, 70] },
  "dining-table": { wide: [-1, 43], narrow: [1, 83] },
};

/** Size of the floor, metres as they appear on the page. */
export const FLOOR = { wide: { across: 5.9, down: 8.75 }, narrow: { across: 3.15, down: 15.9 } };

/** Metres across and down for one half square, in the parallel view of the line-up. */
const ACROSS = SQUARE * Math.SQRT1_2;
const DOWN = ACROSS / 2;

const metres = ([across, down]: [number, number]) => [across * ACROSS, down * DOWN] as const;

/** Place of a piece on the page, metres from the top middle of the floor. */
export function placeOf(id: string) {
  const place = PLACES[id] ?? { wide: [0, 0], narrow: [0, 0] };
  return { wide: metres(place.wide), narrow: metres(place.narrow) };
}

/** A point of the page, metres from the top middle of the floor, along the two directions of the squares. */
export const toFloor = (across: number, down: number): [number, number] => [
  Math.SQRT2 * down + across * Math.SQRT1_2,
  Math.SQRT2 * down - across * Math.SQRT1_2,
];

export const fromFloor = (x: number, y: number): [number, number] => [(x - y) * Math.SQRT1_2, ((x + y) * Math.SQRT1_2) / 2];
