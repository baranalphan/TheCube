export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
/** Left, top, width, height. */
export type Rect = [number, number, number, number];

export const INK = "#0b0b0b";
export const PAPER = "#eeeeec";
export const DIM = "#5f5f5c";

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (t: number) => t * t * (3 - 2 * t);
/** How far t has come from a to b, 0 to 1. */
export const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
export const pad2 = (n: number) => String(n).padStart(2, "0");
export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export interface Env {
  /** The visitor asked for no motion. */
  still: boolean;
  /** There is a mouse. */
  fine: boolean;
  /** The typeface of the site, for the canvases. */
  mono: string;
}

export function readEnv(): Env {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-red-hat-mono").trim();
  return {
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
    fine: matchMedia("(hover: hover) and (pointer: fine)").matches,
    mono: `${family ? `${family}, ` : ""}ui-monospace, monospace`,
  };
}

/** The outline around points. */
export function hull(points: Vec2[]): Vec2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Vec2[]) => {
    const r: Vec2[] = [];
    for (const c of list) {
      while (r.length > 1 && side(r[r.length - 2], r[r.length - 1], c) <= 0) r.pop();
      r.push(c);
    }
    r.pop();
    return r;
  };
  return [...half(p), ...half(p.reverse())];
}

/** How far a point lies outside an outline; 0 inside. */
export function reach(outline: Vec2[], x: number, y: number): number {
  let inside = false;
  let best = 1e9;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[i];
    const [bx, by] = outline[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const ux = bx - ax;
    const uy = by - ay;
    const t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1), 0, 1);
    best = Math.min(best, Math.hypot(ax + ux * t - x, ay + uy * t - y));
  }
  return inside ? 0 : best;
}

export function makeCanvas(width = 1, height = 1): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
}

export function context2d(
  canvas: HTMLCanvasElement,
  options?: CanvasRenderingContext2DSettings,
): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", options);
  if (!context) throw Error("No 2D canvas");
  return context;
}
