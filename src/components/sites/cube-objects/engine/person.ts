import type { Point } from "./util";

/** Half of a standing outline, 1.75 m tall. */
const HALF: Point[] = [
  [0, 1.75], [0.045, 1.738], [0.074, 1.7], [0.08, 1.645], [0.07, 1.585], [0.052, 1.54], [0.054, 1.5], [0.1, 1.465],
  [0.175, 1.436], [0.212, 1.39], [0.228, 1.3], [0.242, 1.15], [0.257, 1.02], [0.263, 0.92], [0.267, 0.85],
  [0.262, 0.79], [0.246, 0.765], [0.233, 0.8], [0.228, 0.88], [0.217, 0.98], [0.2, 1.12], [0.184, 1.22],
  [0.173, 1.27], [0.161, 1.18], [0.152, 1.08], [0.161, 0.98], [0.172, 0.9], [0.17, 0.78], [0.152, 0.62],
  [0.128, 0.49], [0.125, 0.4], [0.117, 0.28], [0.092, 0.12], [0.088, 0.06], [0.106, 0.02], [0.1, 0], [0.046, 0],
  [0.04, 0.06], [0.046, 0.14], [0.038, 0.3], [0.04, 0.46], [0.029, 0.62], [0.013, 0.79], [0, 0.83],
];

export const PERSON_HEIGHT = 1.75;

/** The outline mirrored and smoothed, metres from the middle of the feet. */
export const PERSON: Point[] = (() => {
  const mirrored = HALF.slice(1, -1).reverse().map(([x, z]): Point => [-x, z]);
  const p = [...HALF, ...mirrored];
  const n = p.length;
  return p.flatMap((b, i) => {
    const a = p[(i + n - 1) % n];
    const c = p[(i + 1) % n];
    const d = p[(i + 2) % n];
    const spline = (j: 0 | 1, t: number) =>
      0.5 *
      (2 * b[j] +
        (c[j] - a[j]) * t +
        (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
        (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    return [0, 0.25, 0.5, 0.75].map((t): Point => [spline(0, t), spline(1, t)]);
  });
})();
