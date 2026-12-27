/**
 * Makes the pictures for shared links (og) and the icon for phones. Run it again after
 * scripts/cube-objects-import.mjs:
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/cube-objects-pictures.mjs
 */
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";
import { PLANS } from "../src/components/sites/cube-objects/engine/plan.ts";

const ROOT = "public/sites/cube-objects";
const [WIDTH, HEIGHT] = [1200, 630];
const PAPER = "#eeeeec";
const objects = JSON.parse(await readFile("src/components/sites/cube-objects/data/objects.json", "utf8"));

const svg = (body) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">${body}</svg>`);

/** Resizes a picture and cuts it to the page, since sharp only composites what fits inside. */
async function place(input, x, y, w, h) {
  const [left, top, width, height] = [x, y, w, h].map(Math.round);
  const l = Math.max(0, left);
  const t = Math.max(0, top);
  const r = Math.min(WIDTH, left + width);
  const b = Math.min(HEIGHT, top + height);
  if (r <= l || b <= t) return [];
  const picture = await sharp(input)
    .resize(width, height, { fit: "fill" })
    .extract({ left: l - left, top: t - top, width: r - l, height: b - t });
  return [{ input: await picture.png().toBuffer(), left: l, top: t }];
}

/** One piece in steel, in the camera of its photo, on the squares of the floor. */
async function single(o) {
  const [x0, y0, x1, y1] = o.box;
  const k = Math.min(620 / (x1 - x0), 400 / (y1 - y0));
  const left = WIDTH / 2 - ((x0 + x1) / 2) * k;
  const top = HEIGHT / 2 + 30 - ((y0 + y1) / 2) * k;
  const at = ([x, y, w, h]) => [left + x * k, top + y * k, w * k, h * k];
  const M = o.m;
  const lines = [];
  const [X, Y] = [o.hi[0], o.hi[1]];
  const reach = Math.max(X, Y) * 2 + 0.8;
  const line = (a, b, strong) => {
    const p = [a, b].map(([x, y]) => {
      const w = M[8] * x + M[9] * y + M[11];
      return [left + ((M[0] * x + M[1] * y + M[3]) / w) * k, top + ((M[4] * x + M[5] * y + M[7]) / w) * k, w];
    });
    const far = Math.hypot(...[0, 1].map((i) => Math.max(0, Math.abs((a[i] + b[i]) / 2) - [X, Y][i])));
    const alpha = (strong ? 0.25 : 0.12) * Math.exp(-far / (reach * 0.3));
    if (p.some((q) => q[2] < 0.4) || alpha < 0.008) return;
    lines.push(
      `<path d="M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}L${p[1][0].toFixed(1)} ${p[1][1].toFixed(1)}" stroke-opacity="${alpha.toFixed(3)}"/>`,
    );
  };
  const n = Math.ceil(reach / 0.1);
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const [x, y] = [-X + i * 0.1, -Y + j * 0.1];
      line([x, y], [x + 0.1, y], j % 5 === 0);
      line([x, y], [x, y + 0.1], i % 5 === 0);
    }
  return [
    { input: svg(`<g stroke="#000">${lines.join("")}</g>`), left: 0, top: 0 },
    ...(await place(`${ROOT}/shadow/${o.id}-p.webp`, ...at(o.sh))),
    ...(await place(`${ROOT}/cut/${o.id}.webp`, ...at(o.cut))),
  ];
}

/** Every piece on the first page's floor, drawn as clear volumes with some already steel. */
async function floor() {
  const K = Math.SQRT1_2;
  const S = 84;
  const steel = new Set(["wardrobe-fixed", "armchair-2", "ping-pong-table", "coffee-table"]);
  const u = (x, y) => (x - y) * K;
  const v = (x, y) => (x + y) * K * 0.5;
  const pieces = objects.map((o) => {
    const [gx, gy] = PLANS.wide.pieces[o.id];
    return { o, x: gx * 0.1 + (o.hi[0] - o.lo[0]) / 2, y: gy * 0.1 + (o.hi[1] - o.lo[1]) / 2 };
  });
  const range = (list) => (Math.min(...list) + Math.max(...list)) / 2;
  const cx = range(pieces.flatMap(({ o, x, y }) => [u(x, y) + o.iso[0], u(x, y) + o.iso[1]]));
  const cy = range(pieces.flatMap(({ o, x, y }) => [v(x, y) + o.iso[2], v(x, y) + o.iso[3]]));
  const sx = (a) => WIDTH / 2 + (a - cx) * S;
  const sy = (b) => HEIGHT / 2 + 12 - (b - cy) * S;
  let grid = "";
  for (let i = -200; i <= 200; i++) {
    const c = i * 0.1;
    for (const [a, b] of [
      [
        [c, -20],
        [c, 20],
      ],
      [
        [-20, c],
        [20, c],
      ],
    ])
      grid += `<path d="M${sx(u(...a))} ${sy(v(...a))}L${sx(u(...b))} ${sy(v(...b))}" stroke-opacity="${i % 5 ? 0.05 : 0.13}"/>`;
  }
  const layers = [{ input: svg(`<g stroke="#000">${grid}</g>`), left: 0, top: 0 }];
  for (const { o, x, y } of pieces.sort((a, b) => b.x + b.y - a.x - a.y)) {
    const [a, b, c, d] = o.iso;
    const rim = steel.has(o.id) ? 0 : 0.3;
    const file = steel.has(o.id) ? `steel/${o.id}` : `glass/floor/${o.id}`;
    layers.push(
      ...(await place(
        `${ROOT}/${file}.webp`,
        sx(u(x, y) + a - rim),
        sy(v(x, y) + d + rim),
        (b - a + 2 * rim) * S,
        (d - c + 2 * rim) * S,
      )),
    );
  }
  return layers;
}

const logo = (await readFile("src/components/sites/cube-objects/logo.tsx", "utf8"))
  .match(/"M[^"]+"/g)
  .map((d) => d.slice(1, -1));
const mark = (top) =>
  svg(
    `<g transform="translate(48 ${44 + top}) scale(.085)" fill="none" stroke="#0b0b0b"><path stroke-width="12" d="${logo[0]}"/><path stroke-width="24" d="${logo[1]}"/></g>`,
  );

await mkdir(`${ROOT}/og`, { recursive: true });
const og = async (name, layers, top = 0) =>
  sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: PAPER } })
    .composite([...layers, { input: mark(top), left: 0, top: 0 }])
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(`${ROOT}/og/${name}.jpg`);

// The wardrobes stand at the top left, so here the logo goes to the foot.
await og("all", await floor(), 515);
await Promise.all(objects.map(async (o) => og(o.id, await single(o))));

// Phones want the icon as pixels.
await sharp("src/app/icon.svg", { density: 300 }).resize(180).png().toFile("src/app/apple-icon.png");
