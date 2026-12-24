/**
 * Takes the brushing out of the steel pictures: evens every face of a piece within its own edges,
 * so that light, reflections and outlines stay and the fine strokes go. Reads the designer's
 * pictures from a folder with photo/ and solid/ in it, and writes both into the site:
 *
 *   node scripts/cube-objects-satin.mjs <folder> [id ...]
 */
import { mkdir, readFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import sharp from "sharp";
import { flatCamera, look, readModel, studioCamera } from "./cube-objects-model.mjs";

const SITE = "public/sites/cube-objects";
const OUT = process.env.CUBE_OUT ?? SITE;
/** Reach of the evening, metres on the piece. */
const REACH = 0.02;
/** Tones further apart than this belong to a reflection or a shadow, not to the brushing. */
const APART = 16;

/** Distance in pixels from the edge of the face each pixel belongs to, up to `far`. */
function inset(id, width, height, far) {
  const to = new Uint8Array(id.length).fill(far);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      if (id[at] < 0) to[at] = 0;
      else if ((x + 1 < width && id[at + 1] !== id[at]) || (y + 1 < height && id[at + width] !== id[at])) to[at] = 0;
      else if ((x && id[at - 1] !== id[at]) || (y && id[at - width] !== id[at])) to[at] = 0;
    }
  }
  const step = (at, from) => {
    if (to[from] + 1 < to[at]) to[at] = to[from] + 1;
  };
  for (let at = width; at < to.length; at++) {
    step(at, at - 1);
    step(at, at - width);
  }
  for (let at = to.length - width - 1; at >= 0; at--) {
    step(at, at + 1);
    step(at, at + width);
  }
  return to;
}

/** Evens `from` along one axis within each face; `guide` keeps tones apart that differ too much. */
function pass(from, id, skip, { width, height }, sigma, stride, guide) {
  const reach = Math.ceil(sigma * 2.2);
  const weight = Float32Array.from({ length: reach + 1 }, (_, k) => Math.exp((-k * k) / (2 * sigma * sigma)));
  const to = from.map((a) => Float32Array.from(a));
  for (let at = 0; at < id.length; at++) {
    if (id[at] < 0 || skip[at]) continue;
    const place = stride === 1 ? at % width : Math.floor(at / width);
    const end = stride === 1 ? width : height;
    let count = 0;
    let [r, g, b] = [0, 0, 0];
    for (let k = -Math.min(reach, place); k <= reach && place + k < end; k++) {
      const other = at + k * stride;
      if (id[other] !== id[at] || skip[other]) continue;
      let w = weight[k < 0 ? -k : k];
      if (guide) {
        const d = (guide[other] - guide[at]) / APART;
        w *= Math.exp(-0.5 * d * d);
      }
      count += w;
      r += from[0][other] * w;
      g += from[1][other] * w;
      b += from[2][other] * w;
    }
    to[0][at] = r / count;
    to[1][at] = g / count;
    to[2][at] = b / count;
  }
  return to;
}

/** One picture without its brushing. `rim` is the width of the outline that stays as it is, px. */
async function even(file, camera, model, scale, rim) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const view = look(model, { ...camera, width, height }, 1);
  const faces = new Map();
  const id = view.seen.map((index) => {
    if (index < 0) return -1;
    const { face } = view.set[index];
    if (!face.meshed) return -1;
    if (!faces.has(face)) faces.set(face, faces.size);
    return faces.get(face);
  });
  const depth = inset(id, width, height, rim + 3);
  const skip = depth.map((d) => (d < rim ? 1 : 0));
  const from = [0, 1, 2].map((c) => Float32Array.from({ length: id.length }, (_, at) => data[at * channels + c]));
  const size = { width, height };
  const sigma = REACH * scale;
  // First a plain blur to know the tone without strokes, then an evening that respects that tone.
  const plain = pass(pass(from, id, skip, size, sigma * 0.6, 1), id, skip, size, sigma * 0.6, width);
  const guide = plain[1];
  let to = pass(pass(from, id, skip, size, sigma, 1, guide), id, skip, size, sigma, width, guide);
  to = pass(pass(to, id, skip, size, sigma * 0.7, width, to[1]), id, skip, size, sigma * 0.7, 1, to[1]);
  for (let at = 0; at < id.length; at++) {
    if (skip[at] || id[at] < 0) continue;
    const mix = Math.min(1, (depth[at] - rim + 1) / 3);
    for (let c = 0; c < 3; c++) data[at * channels + c] = Math.round(from[c][at] * (1 - mix) + to[c][at] * mix);
  }
  return sharp(data, { raw: info });
}

async function make({ o, source, data }) {
  const model = readModel(data);
  const webp = (picture, name) => picture.webp({ quality: 88, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/${name}.webp`);

  const solid = `${source}/solid/${o.id}.webp`;
  const flat = (await sharp(solid).metadata()).width / (o.iso[1] - o.iso[0]);
  await webp(await even(solid, flatCamera(o, flat, 0), model, flat, 2), `solid/${o.id}`);

  const photo = `${source}/photo/${o.id}.webp`;
  const k = o.pw[1] / o.pc[2];
  const camera = studioCamera(o, o.pc, k);
  const [a, b] = [camera.to([0, 0, 0]), camera.to([0, 0, o.hi[2]])];
  const picture = await (await even(photo, camera, model, Math.hypot(a[0] - b[0], a[1] - b[1]) / o.hi[2], 4)).png().toBuffer();
  await webp(sharp(picture), `photo/${o.id}`);
  await webp(sharp(picture).resize(o.pw[0]), `photo/${o.id}-s`);
}

if (isMainThread) {
  const [source, ...only] = process.argv.slice(2);
  if (!source) throw new Error("Which folder holds the designer's photo/ and solid/?");
  const records = JSON.parse(await readFile("src/components/sites/cube-objects/data/objects.json", "utf8"));
  const models = JSON.parse(await readFile(`${SITE}/models.json`, "utf8"));
  const queue = records.filter((o) => !only.length || only.includes(o.id));
  for (const folder of ["photo", "solid"]) await mkdir(`${OUT}/${folder}`, { recursive: true });
  const next = async () => {
    for (let o = queue.shift(); o; o = queue.shift()) {
      await new Promise((resolve, reject) => {
        new Worker(new URL(import.meta.url), { workerData: { o, source, data: models[o.id] } }).once("message", resolve).once("error", reject);
      });
      console.log(o.id);
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, Math.max(1, availableParallelism() >> 1)) }, next));
} else {
  await make(workerData);
  parentPort.postMessage("done");
}
