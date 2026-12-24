import type { ObjectRecord } from "../objects";

const SVG = "http://www.w3.org/2000/svg";
/** Side of a square, metres, as in the line-up. */
const SQUARE = 0.5;
/** The floor goes on this far beyond the piece, metres. */
const BEYOND = 2.6;
/** Nearest depth that is still in front of the camera, as a share of the piece's own. */
const NEAR = 0.25;

/** Turns studio pixels into page pixels. */
interface Place {
  left: number;
  top: number;
  k: number;
}

export interface FloorShape {
  /** The lines of the squares, the ten to a metre between them, and the footprint of the piece. */
  lines: string;
  fine: string;
  base: string;
  /** Middle of the piece on the floor, and how far the floor reaches to the side and to the front, px. */
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** CSS pixels per metre across and up, at the middle of the piece. */
  across: number;
  up: number;
}

/** The corner of a piece's footprint that is nearest to its studio camera. The squares count from here. */
export function nearCorner({ lo, hi, m }: ObjectRecord): [number, number] {
  return [m[8] > 0 ? lo[0] : hi[0], m[9] > 0 ? lo[1] : hi[1]];
}

/** The squares of the floor as the studio camera of a piece sees them. */
export function floorShape(o: ObjectRecord, { left, top, k }: Place): FloorShape {
  const M = o.m;
  const depth = (x: number, y: number) => M[8] * x + M[9] * y + M[11];
  const at = (x: number, y: number, z = 0) => {
    const w = depth(x, y) + M[10] * z;
    return [
      left + ((M[0] * x + M[1] * y + M[2] * z + M[3]) / w) * k,
      top + ((M[4] * x + M[5] * y + M[6] * z + M[7]) / w) * k,
    ];
  };
  const near = depth(0, 0) * NEAR;
  const reach = Math.max(o.hi[0], o.hi[1]) + BEYOND;
  const n = Math.ceil(reach / SQUARE);
  const [cx, cy] = nearCorner(o);
  const place = (p: [number, number]) => at(...p).map((v) => v.toFixed(1)).join(" ");
  const line = (a: [number, number], b: [number, number]) => {
    const [da, db] = [depth(...a) - near, depth(...b) - near];
    if (da <= 0 && db <= 0) return "";
    // A line that runs past the camera ends just before it.
    const cut = (from: [number, number], to: [number, number], f: number): [number, number] => [
      from[0] + (to[0] - from[0]) * f,
      from[1] + (to[1] - from[1]) * f,
    ];
    const p = da <= 0 ? cut(a, b, -da / (db - da)) : a;
    const q = db <= 0 ? cut(b, a, -db / (da - db)) : b;
    return `M${place(p)}L${place(q)}`;
  };
  const net = (size: number, count: number, but = 0) => {
    let d = "";
    for (let i = -count; i <= count; i++) {
      if (but && i % but === 0) continue;
      const [x, y, far] = [cx + i * size, cy + i * size, count * size];
      d += line([x, cy - far], [x, cy + far]) + line([cx - far, y], [cx + far, y]);
    }
    return d;
  };
  const lines = net(SQUARE, n + 2);
  const fine = net(SQUARE / 5, n * 5, 5);
  const [x0, y0] = o.lo;
  const [x1, y1] = o.hi;
  const base = `M${place([x0, y0])}L${place([x1, y0])}L${place([x1, y1])}L${place([x0, y1])}Z`;
  // Across the page and away from the camera, along the floor.
  const l = Math.hypot(M[8], M[9]);
  const [ax, ay] = [M[8] / l, M[9] / l];
  const [x, y] = at(0, 0);
  const middle = o.hi[2] / 2;
  const side = at(ay * 0.5, -ax * 0.5, middle);
  const other = at(-ay * 0.5, ax * 0.5, middle);
  const across = Math.hypot(side[0] - other[0], side[1] - other[1]);
  const front = at(-ax * 0.5, -ay * 0.5)[1] - at(ax * 0.5, ay * 0.5)[1];
  return { lines, fine, base, x, y, rx: across * reach, ry: Math.abs(front) * reach, across, up: at(0, 0, middle - 0.5)[1] - at(0, 0, middle + 0.5)[1] };
}

/** The floor below the piece on its own page: drawn once for each piece, then only faded. */
export class Floor {
  readonly el = document.createElementNS(SVG, "svg");

  constructor() {
    this.el.setAttribute("class", "co-squares");
  }

  /** Lays the floor for a piece and returns the scale at its middle. */
  lay(o: ObjectRecord, place: Place): FloorShape {
    const f = floorShape(o, place);
    const fade = (id: string, stops: string) =>
      `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) scale(${f.rx.toFixed(1)} ${f.ry.toFixed(1)})">${stops}</radialGradient>`;
    this.el.innerHTML = `<defs>${fade("co-lines", '<stop offset=".25" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>')}${fade("co-fine", '<stop offset=".1" stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/>')}${fade("co-pool", '<stop stop-color="#fff" stop-opacity=".17"/><stop offset=".3" stop-color="#fff" stop-opacity=".07"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/>')}</defs><rect width="100%" height="100%" fill="url(#co-pool)"/><path d="${f.fine}" stroke="url(#co-fine)" fill="none"/><path d="${f.lines}" stroke="url(#co-lines)" fill="none"/><path d="${f.base}" fill="#ffffff12"/>`;
    return f;
  }

  set on(on: boolean) {
    this.el.classList.toggle("is-on", on);
  }
}
