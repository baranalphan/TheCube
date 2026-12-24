/**
 * Makes the pictures that show a piece as half drawing, half photo: the share images (og) and the
 * picture on the about page. Run it again when the designer sends new pictures:
 *
 *   node scripts/cube-objects-pictures.mjs
 */
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";
import { floorShape } from "../src/components/sites/cube-objects/engine/floor.ts";

const ROOT = "public/sites/cube-objects";
const objects = JSON.parse(await readFile("src/components/sites/cube-objects/data/objects.json", "utf8"));

const canvas = (width, height, background = "#000") => sharp({ create: { width, height, channels: 4, background } });

/** Resizes a picture and cuts it to the page, since sharp only composites what fits inside. */
async function place(file, { x, y, w, h }, page) {
  const box = { left: Math.round(x), top: Math.round(y), width: Math.round(w), height: Math.round(h) };
  const left = Math.max(page.left ?? 0, box.left);
  const top = Math.max(0, box.top);
  const right = Math.min(page.right ?? page.width, box.left + box.width);
  const bottom = Math.min(page.height, box.top + box.height);
  if (right <= left || bottom <= top) return [];
  const input = await sharp(file)
    .resize(box.width, box.height, { fit: "fill" })
    .extract({ left: left - box.left, top: top - box.top, width: right - left, height: bottom - top })
    .png()
    .toBuffer();
  return [{ input, left, top }];
}

/** The cut from cube.css, as tall as the page. */
const cut = (height) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="90" height="${height}" viewBox="0 0 120 800" preserveAspectRatio="none">
  <defs>
    <radialGradient id="g"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".12" stop-color="#fff" stop-opacity=".26"/>
      <stop offset=".4" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="l" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".16" stop-color="#fff"/>
      <stop offset=".7" stop-color="#fff"/><stop offset=".92" stop-color="#fff" stop-opacity="0"/></linearGradient>
  </defs>
  <ellipse cx="60" cy="340" rx="60" ry="390" fill="url(#g)"/>
  <rect x="56.5" width="7" height="800" fill="url(#l)" opacity=".38"/><rect x="58.8" width="2.4" height="800" fill="url(#l)"/></svg>`);

const logo = (width) => sharp(`${ROOT}/logo.png`).resize(width).png().toBuffer();

/** The floor of a piece as its camera sees it, right of the cut. */
function ground(o, place, width, height, from) {
  const f = floorShape(o, place);
  const fade = (id, stops) =>
    `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${f.x} ${f.y}) scale(${f.rx} ${f.ry})">${stops}</radialGradient>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width - from}" height="${height}" viewBox="${from} 0 ${width - from} ${height}">
  <defs>${fade("l", '<stop offset=".25" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>')}
  ${fade("n", '<stop offset=".1" stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/>')}
  ${fade("p", '<stop stop-color="#fff" stop-opacity=".17"/><stop offset=".3" stop-color="#fff" stop-opacity=".07"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/>')}</defs>
  <rect width="${width}" height="${height}" fill="url(#p)"/><path d="${f.fine}" fill="none" stroke="url(#n)"/><path d="${f.lines}" fill="none" stroke="url(#l)"/><path d="${f.base}" fill="#fff" fill-opacity=".07"/></svg>`);
}

/** One piece in the camera of its photo: photo left of the cut, drawing right of it. */
async function halves(o, width, height, fill) {
  const [x0, y0, x1, y1] = o.box;
  const k = Math.min((width * fill) / (x1 - x0), (height * fill) / (y1 - y0));
  const left = width / 2 - ((x0 + x1) / 2) * k;
  const top = height / 2 - ((y0 + y1) / 2) * k;
  const at = ([x, y, w, h]) => ({ x: left + x * k, y: top + y * k, w: w * k, h: h * k });
  const middle = Math.round(width / 2);
  return [
    { input: ground(o, { left, top, k }, width, height, middle), left: middle, top: 0 },
    ...(await place(`${ROOT}/photo/${o.id}.webp`, at(o.pc), { width, height, right: middle })),
    ...(await place(`${ROOT}/steel/${o.id}.webp`, at(o.crop), { width, height, left: middle })),
    { input: cut(height), left: middle - 45, top: 0 },
  ];
}

/** Half a square of the home page, px across; half as much down. The squares measure 50 cm. */
const half = (s) => s * 0.5 * Math.SQRT1_2;

/** The squares, fading out at the sides. */
function squares(width, height, s) {
  const reach = Math.ceil(height / half(s));
  const lines = Array.from({ length: Math.ceil(width / half(s) / 2) + 2 * reach }, (_, i) => {
    const x = (i - reach) * half(s) * 2;
    return `M${x} 0l${2 * height} ${height}M${x} 0l${-2 * height} ${height}`;
  }).join("");
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs><radialGradient id="f"><stop offset=".45" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
  <path d="${lines}" fill="none" stroke="url(#f)"/></svg>`);
}

/** Every piece at one scale, as on the home page. */
async function lineup(width, height) {
  const rows = [objects.slice(0, 6), objects.slice(6)];
  const size = (o) => [o.iso[1] - o.iso[0], o.iso[3] - o.iso[2]];
  const side = 48;
  const s = 128;
  const layers = [{ input: squares(width, height, s), left: 0, top: 0 }];
  let floor = 268;
  for (const row of rows) {
    const free = width - 2 * side - row.reduce((sum, o) => sum + size(o)[0] * s, 0);
    let x = side;
    for (const o of row) {
      const [w, h] = size(o).map((v) => v * s);
      const m = o.iso[4] * s;
      // The near corner of the piece goes to the closest crossing of the lines.
      const [lx, ly] = o.lo;
      const corner = [((lx - ly) * Math.SQRT1_2 - o.iso[0]) * s, (o.iso[3] - ((lx + ly) * Math.SQRT1_2) / 2) * s];
      const across = Math.round((x + corner[0]) / half(s));
      const down = Math.round(((floor - h + corner[1]) / half(s)) * 2);
      const on = down + ((across + down) % 2);
      const box = { x: across * half(s) - corner[0] - m, y: (on * half(s)) / 2 - corner[1] - m, w: w + 2 * m, h: h + 2 * m };
      layers.push(...(await place(`${ROOT}/index/${o.id}.webp`, box, { width, height })));
      x += w + free / (row.length - 1);
    }
    floor = 590;
  }
  return layers;
}

await mkdir(`${ROOT}/og`, { recursive: true });
const mark = { input: await logo(240), left: 48, top: 40 };
const og = async (name, layers) =>
  canvas(1200, 630).composite([...layers, mark]).flatten({ background: "#000" }).jpeg({ quality: 86, mozjpeg: true }).toFile(`${ROOT}/og/${name}.jpg`);

await og("all", await lineup(1200, 630));
for (const o of objects) await og(o.id, await halves(o, 1200, 630, 0.72));

const chair = objects.find((o) => o.id === "armchair-2");
await canvas(1600, 900).composite(await halves(chair, 1600, 900, 0.78)).flatten({ background: "#000" }).webp({ quality: 82 }).toFile(`${ROOT}/about.webp`);

// Phones want the icon as pixels.
await sharp("src/app/icon.svg", { density: 300 }).resize(180).png().toFile("src/app/apple-icon.png");
