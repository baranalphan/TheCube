import { INK, type Vec2 } from "./util";

interface CrosshairOptions {
  x: number;
  y: number;
  W: number;
  H: number;
  /** Pixels per metre at the pointer. */
  scale: number;
  /** Half the side of the small square. */
  box: number;
  strong: boolean;
  /** Where a name stands on the line there are no numbers. */
  clear?: Vec2;
  /** Where a name crosses the upright line, the line stops. */
  gap?: Vec2 | null;
}

/** The pointer: two hairlines through the whole window, a small square, and a scale in centimetres with zero at the pointer. */
export function crosshair(k: CanvasRenderingContext2D, mono: string, options: CrosshairOptions) {
  const { x, y, W, H, scale, box, strong, clear = [0, 0], gap = null } = options;
  k.save();
  k.lineWidth = 1;
  k.strokeStyle = strong ? "#0b0b0b8c" : "#0b0b0b59";
  k.beginPath();
  k.moveTo(0, y);
  k.lineTo(x - box, y);
  k.moveTo(x + box, y);
  k.lineTo(W, y);
  const down = (a: number, b: number) => {
    if (b <= a) return;
    k.moveTo(x, a);
    k.lineTo(x, b);
  };
  const [g0, g1] = gap ?? [-9, -9];
  if (g1 < y) {
    down(0, g0);
    down(Math.max(0, g1), y - box);
    down(y + box, H);
  } else {
    down(0, y - box);
    down(y + box, g0);
    down(g1, H);
  }
  k.stroke();

  // Marks stay at least 8.5 px apart, numbers 58 px.
  const step = [1, 2, 5, 10, 20, 50].find((c) => (c * scale) / 100 >= 8.5) ?? 100;
  const every = [5, 10, 20, 50].find((n) => (n * step * scale) / 100 >= 58 && (n * step) % 10 === 0) ?? 10;
  const d = (step * scale) / 100;
  const mark = (i: number, big: boolean) => (big ? 7 : i % 5 ? 3 : 5);
  const numbers: [number, number, number, CanvasTextAlign][] = [];
  k.beginPath();
  for (const [side, end] of [
    [1, W - x],
    [-1, x],
  ])
    for (let i = 1; i * d < end; i++) {
      if (i * d < box + 3) continue;
      const X = x + side * i * d;
      const big = i % every === 0;
      k.moveTo(X, y);
      k.lineTo(X, y - mark(i, big));
      if (big && (X < clear[0] || X > clear[1])) numbers.push([i * step, X, y - 10, "center"]);
    }
  for (const [side, end] of [
    [1, H - y],
    [-1, y],
  ])
    for (let i = 1; i * d < end; i++) {
      const Y = y + side * i * d;
      if (i * d < box + 3 || (gap && Y > gap[0] && Y < gap[1])) continue;
      const big = i % every === 0;
      k.moveTo(x, Y);
      k.lineTo(x - mark(i, big), Y);
      if (big) numbers.push([i * step, x - 10, Y + 3.5, "right"]);
    }
  k.strokeStyle = "#0b0b0b7a";
  k.stroke();
  k.font = `10px ${mono}`;
  k.fillStyle = INK;
  k.globalAlpha = 0.62;
  k.textBaseline = "alphabetic";
  for (const [n, X, Y, align] of numbers) {
    k.textAlign = align;
    k.fillText(String(n), X, Y);
  }
  k.globalAlpha = 1;
  k.strokeStyle = INK;
  k.strokeRect(x - box, y - box, box * 2, box * 2);
  k.restore();
}
