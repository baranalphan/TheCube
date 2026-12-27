import type { ObjectRecord } from "./objects";
import { ASSETS } from "./site";

/** Widths made beside the full photo by scripts/cube-objects-import.mjs. */
const WIDTHS = [640, 1600];

/** A studio photo for an <img>: the browser takes the size it needs, up to the full one. */
export function photo(o: ObjectRecord, n: number) {
  const file = `${ASSETS}/shots/${o.id}-${n}`;
  const [width, height] = o.sizes[n];
  const smaller = WIDTHS.filter((w) => w < width).map((w) => `${file}-${w}.webp ${w}w`);
  return { src: `${file}.webp`, srcSet: [...smaller, `${file}.webp ${width}w`].join(", "), width, height };
}

/** The same photo, tiny and at once there, to stand in while the real one loads. */
export const photoStandIn = (o: ObjectRecord, n: number) => `url("${ASSETS}/shots/${o.id}-${n}-t.webp")`;
