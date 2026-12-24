/**
 * Draws every piece from its measured model: matt faces under a soft lamp, sharp edges and a fine
 * square mesh, one square to 10 cm. Makes the pictures in index/, lit/, steel/ and light/, and writes
 * their place into objects.json. Run it again when the designer sends new models:
 *
 *   node scripts/cube-objects-drawings.mjs [id ...]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import sharp from "sharp";
import { nearCorner } from "../src/components/sites/cube-objects/engine/floor.ts";
import { clamp, cross, dot, flatCamera, look, readModel, smooth, studioCamera, unit } from "./cube-objects-model.mjs";

const ROOT = process.env.CUBE_OUT ?? "public/sites/cube-objects";
const SOURCE = "public/sites/cube-objects";
const RECORDS = "src/components/sites/cube-objects/data/objects.json";

/** Samples per pixel along each side, for smooth edges. */
const FINE = 3;
const MESH = 0.1;
/** The line-up: pixels per metre, and room for the shadow around a piece, metres. */
const SCALE = 460;
const MARGIN = 0.34;
/** The piece on its own page: longest side of the picture, and room around it, px of the studio render. */
const LONGEST = 1500;
const SMALL = 800;
const ROOM = 150;
const LIGHT_FRAMES = 5;
const LIGHT = 760;
const LIT = 300;
const RAYS = 128;

/** Whether a sheet stands in the way of a ray. */
function blocked(sheets, hole, p, d) {
  for (let i = 0; i < sheets.length; i++) {
    const s = sheets[i];
    const D = d[0] * s.n[0] + d[1] * s.n[1] + d[2] * s.n[2];
    if (Math.abs(D) < 1e-9) continue;
    const t = ((s.o[0] - p[0]) * s.n[0] + (s.o[1] - p[1]) * s.n[1] + (s.o[2] - p[2]) * s.n[2]) / D;
    if (t < 1e-3) continue;
    const x = p[0] + d[0] * t - s.o[0];
    const y = p[1] + d[1] * t - s.o[1];
    const z = p[2] + d[2] * t - s.o[2];
    const v = (x * s.e[0] + y * s.e[1] + z * s.e[2]) / s.ee;
    if (v < 0 || v > 1) continue;
    const u = ((x - s.e[0] * v) * s.h[0] + (y - s.e[1] * v) * s.h[1] + (z - s.e[2] * v) * s.h[2]) / s.hh;
    if (Math.abs(u) > 1 + (s.k - 1) * v) continue;
    // The tray cut out of the coffee table's top.
    if (i === hole) {
      const X = x + s.o[0];
      const Y = y + s.o[1];
      if (X > 0 && Y > 0 && X < 0.25 && Y < 0.25) continue;
    }
    return true;
  }
  return false;
}

// ---- drawing

/** Everything one view needs: which face each fine sample sees and where, and the lines. */
function trace(model, camera, hole) {
  const view = look(model, camera, FINE);
  return { ...view, hole, lines: outline(model, camera, view) };
}

/** Soft light from above and from the left of the camera, kept off by the other sheets. */
function lamp(model, camera, { seen, set, point, W, hole }) {
  const { width, height, right, up } = camera;
  const key = unit(right.map((v, i) => -0.62 * v + 0.72 * up[i] + (i === 2 ? 0.35 : 0)));
  const sky = (d) => {
    if (d[2] < 0) return 0.1 + 0.16 * (1 + d[2]);
    return 0.2 + 0.5 * d[2] + 1.15 * Math.max(0, dot(d, key)) ** 5;
  };
  const E = new Float32Array(width * height);
  const known = new Float32Array(width * height);
  const id = new Int32Array(width * height).fill(-1);
  const faces = new Map();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = x * FINE + (FINE >> 1);
      const sy = y * FINE + (FINE >> 1);
      const index = seen[sy * W + sx];
      if (index < 0) continue;
      const t = set[index];
      if (!faces.has(t.face)) faces.set(t.face, faces.size);
      id[y * width + x] = faces.get(t.face);
      // Every other pixel is enough for light this soft.
      if (x % 2 || y % 2) continue;
      known[y * width + x] = 1;
      const p = point(t, sx + 0.5, sy + 0.5);
      const v = camera.ahead(p);
      const n = dot(t.face.n, v) > 0 ? t.face.n.map((c) => -c) : t.face.n;
      const a = Math.abs(n[2]) > 0.9 ? unit(cross([1, 0, 0], n)) : unit(cross([0, 0, 1], n));
      const b = cross(n, a);
      const from = p.map((c, i) => c + n[i] * 0.007);
      const spin = ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1) * Math.PI * 2;
      let sum = 0;
      for (let i = 0; i < RAYS; i++) {
        const r = Math.sqrt((i + 0.5) / RAYS);
        const f = i * 2.399963 + spin;
        const c = Math.sqrt(1 - r * r);
        const d = [0, 1, 2].map((j) => a[j] * r * Math.cos(f) + b[j] * r * Math.sin(f) + n[j] * c);
        sum += blocked(model.sheets, hole, from, d) ? 0.07 : sky(d);
      }
      E[y * width + x] = sum / RAYS;
    }
  }
  // Evens out the grain, but never across an edge.
  const pass = (from, have, dx, dy) => {
    const to = new Float32Array(from.length);
    const got = new Float32Array(from.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const at = y * width + x;
        if (id[at] < 0) continue;
        let sum = 0;
        let count = 0;
        for (let k = -7; k <= 7; k++) {
          const u = x + k * dx;
          const v = y + k * dy;
          if (u < 0 || v < 0 || u >= width || v >= height || id[v * width + u] !== id[at]) continue;
          const w = have[v * width + u] * Math.exp((-k * k) / 18);
          sum += from[v * width + u] * w;
          count += w;
        }
        if (!count) continue;
        to[at] = sum / count;
        got[at] = 1;
      }
    }
    return [to, got];
  };
  const [even, lit] = pass(...pass(E, known, 1, 0), 0, 1);
  // Fine samples next to an edge may belong to a face whose middle sample lies a pixel away.
  return (x, y, face) => {
    const want = faces.get(face);
    const px = Math.floor(x / FINE);
    const py = Math.floor(y / FINE);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const u = px + dx;
      const v = py + dy;
      if (u >= 0 && v >= 0 && u < width && v < height && id[v * width + u] === want && lit[v * width + u]) return even[v * width + u];
    }
    return 0.3;
  };
}

/** The edges that are not hidden behind a face: how much each fine sample is covered, and how high it stands. */
function outline(model, camera, { depth, seen, set, W, H }) {
  const cover = new Float32Array(W * H);
  const level = new Float32Array(W * H);
  const half = 0.72 * FINE;
  for (const { p, q, sharp: keen, faces } of model.edges) {
    // A round part has no edges, only an outline: where it turns away from the eye.
    if (!keen) {
      const v = camera.ahead(p);
      if (dot(faces[0].n, v) * dot(faces[1].n, v) > 0) continue;
    }
    const a = camera.to(p);
    const b = camera.to(q);
    const [x0, y0, x1, y1] = [a[0] * FINE, a[1] * FINE, b[0] * FINE, b[1] * FINE];
    const l2 = (x1 - x0) ** 2 + (y1 - y0) ** 2;
    if (l2 < 1) continue;
    const reach = half + 1;
    const lean = (x1 - x0) / (y1 - y0);
    const strip = (reach * Math.sqrt(l2)) / Math.abs(y1 - y0) + 1;
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - reach)); y <= Math.min(H - 1, Math.max(y0, y1) + reach); y++) {
      const near = x0 + (y + 0.5 - y0) * lean;
      const from = Number.isFinite(near) ? Math.max(Math.min(x0, x1) - reach, near - strip) : Math.min(x0, x1) - reach;
      const to = Number.isFinite(near) ? Math.min(Math.max(x0, x1) + reach, near + strip) : Math.max(x0, x1) + reach;
      for (let x = Math.max(0, Math.floor(from)); x <= Math.min(W - 1, to); x++) {
        const px = x + 0.5 - x0;
        const py = y + 0.5 - y0;
        const t = clamp((px * (x1 - x0) + py * (y1 - y0)) / l2);
        const away = Math.hypot(px - (x1 - x0) * t, py - (y1 - y0) * t);
        const c = clamp(half + 0.5 - away);
        const at = y * W + x;
        if (c <= cover[at]) continue;
        const inv = a[2] * (1 - t) + b[2] * t;
        const d = (a[2] * a[3] * (1 - t) + b[2] * b[3] * t) / inv;
        // Its own faces may lie a little before a line, any other face hides it.
        const own = seen[at] >= 0 && faces.includes(set[seen[at]].face);
        if (d > depth[at] + (own ? 0.014 : 0.001)) continue;
        cover[at] = c;
        level[at] = (a[2] * p[2] * (1 - t) + b[2] * q[2] * t) / inv;
      }
    }
  }
  return { cover, level };
}

/** Strength of the square mesh on a face at a fine sample. */
function mesh(view, t, x, y, p) {
  const { face } = t;
  if (!face.meshed) return 0;
  const px = view.point(t, x + 1, y);
  const py = view.point(t, x, y + 1);
  let line = 0;
  for (const [j, axis] of [face.a, face.b].entries()) {
    const v = (dot(axis, p) - face.from[j]) / MESH;
    const rate = Math.hypot(dot(axis, px) - dot(axis, p), dot(axis, py) - dot(axis, p)) / MESH;
    const away = Math.abs(v - Math.round(v)) / rate;
    // Squares that shrink to a few pixels would only shimmer.
    line = Math.max(line, clamp(0.42 * FINE + 0.5 - away) * smooth(3.5, 9, 1 / rate / FINE));
  }
  return line;
}

/** Sums fine samples into pixels: light, and how much of what lies behind shows through. */
function collect(view, sample) {
  const { W, H, width, height } = view;
  const L = new Float32Array(width * height);
  const A = new Float32Array(width * height);
  const part = 1 / FINE / FINE;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const s = sample(x, y, y * W + x);
      if (!s) continue;
      const at = Math.floor(y / FINE) * width + Math.floor(x / FINE);
      L[at] += s[0] * s[1] * part;
      A[at] += s[1] * part;
    }
  }
  return { L, A };
}

function blur(from, width, height, radius) {
  const pass = (a, dx, dy) => {
    const to = new Float32Array(a.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let count = 0;
        for (let k = -radius * 2; k <= radius * 2; k++) {
          const w = Math.exp((-k * k) / (radius * radius));
          count += w;
          const u = x + k * dx;
          const v = y + k * dy;
          if (u >= 0 && v >= 0 && u < width && v < height) sum += a[v * width + u] * w;
        }
        to[y * width + x] = sum / count;
      }
    }
    return to;
  };
  return pass(pass(from, 1, 0), 0, 1);
}

const EDGE = 0.95;

/** The finished drawing, with the shadow it throws on a floor that shows through. */
function draw(model, view, camera, shade) {
  const { width, height, seen, set, lines } = view;
  const light = lamp(model, camera, view);
  const { L, A } = collect(view, (x, y, at) => {
    const c = lines.cover[at];
    const index = seen[at];
    if (index < 0) return c ? [EDGE, c] : null;
    const t = set[index];
    const p = view.point(t, x + 0.5, y + 0.5);
    const tone = 0.03 + 0.62 * light(x, y, t.face) ** 1.35;
    const m = mesh(view, t, x + 0.5, y + 0.5, p);
    const face = tone + m * (0.07 + 0.36 * tone);
    return [face + (EDGE - face) * c, 1];
  });
  const glow = blur(collect(view, (x, y, at) => (lines.cover[at] ? [1, lines.cover[at]] : null)).A, width, height, Math.round(width / 220));
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const f = camera.floor(x + 0.5, y + 0.5);
      const side = smooth(0, 0.07, Math.min(x + 0.5, y + 0.5, width - x - 0.5, height - y - 0.5) / Math.min(width, height));
      const dark = f ? shade(f) * side : 0;
      const g = glow[at] * 0.34 * side;
      // Shadow, then the glow of the edges, then the piece.
      const under = g + dark * (1 - g);
      const a = A[at] + under * (1 - A[at]);
      const l = L[at] + g * (1 - A[at]) + g * 0.35 * A[at];
      const v = a > 1e-4 ? clamp(l / a) * 255 : 0;
      out.set([v, v, v * 0.987, clamp(a) * 255].map(Math.round), at * 4);
    }
  }
  return sharp(out, { raw: { width, height, channels: 4 } });
}

/** Light that climbs the lines of the drawing, one height per frame. */
function climbing(frame, top) {
  const middle = ((frame + 0.5) / LIGHT_FRAMES) * top * 1.1 - 0.05 * top;
  const wide = (top / LIGHT_FRAMES) * 0.95 + 0.03;
  return (z) => Math.exp(-(((z - middle) / wide) ** 2) * 2);
}

/** Only the light in the lines, as strong at each height as `band` says. */
function shine(view, band) {
  const { width, height, seen, set, lines } = view;
  const { A } = collect(view, (x, y, at) => {
    let v = lines.cover[at] * band(lines.level[at]);
    if (seen[at] >= 0) {
      const t = set[seen[at]];
      const p = view.point(t, x + 0.5, y + 0.5);
      const b = band(p[2]);
      if (b > 0.02) v = Math.max(v, b * (0.05 + 0.75 * mesh(view, t, x + 0.5, y + 0.5, p)));
    }
    return v > 0.004 ? [1, v] : null;
  });
  const glow = blur(A, width, height, 5);
  const out = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < A.length; i++) out[i * 4 + 3] = Math.round(clamp(A[i] + glow[i] * 0.6) * 255);
  return sharp(out, { raw: { width, height, channels: 4 } });
}

/** Lays the mesh so that every face carries on the squares of the floor, which start at a corner of the piece. */
function rule(model, [x, y]) {
  for (const { face } of model.triangles) {
    const from = [x, y, 0];
    // A sloping face counts from its foot.
    face.from = [dot(face.a, from), face.level ? dot(face.b, from) : face.lo[1]];
  }
}

async function make(o, data) {
  const model = readModel(data);
  const hole = o.id === "coffee-table" ? data.q.findIndex((v) => v[2] > 0.3 && Math.abs(v[5]) < 0.01) : -1;
  const map = await sharp(`${SOURCE}/shadow/${o.id}.webp`).greyscale().raw().toBuffer({ resolveWithObject: true });
  const shade = ([x, y]) => {
    const u = (x / data.R) * 0.5 + 0.5;
    const v = (y / data.R) * 0.5 + 0.5;
    if (u < 0 || v < 0 || u > 1 || v > 1) return 0;
    const { width, height, channels } = map.info;
    const X = clamp(u * width - 0.5, 0, width - 1.001);
    const Y = clamp(v * height - 0.5, 0, height - 1.001);
    const at = (i, j) => map.data[(Math.floor(Y) + j) * width * channels + (Math.floor(X) + i) * channels] / 255;
    const [fx, fy] = [X % 1, Y % 1];
    const lit = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
    return clamp(1 - lit * 1.12) * (1 - smooth(0.8, 1, Math.max(Math.abs(x), Math.abs(y)) / data.R));
  };
  const webp = (picture, quality, path) => picture.webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`${ROOT}/${path}.webp`);

  rule(model, o.lo);
  const flat = flatCamera(o, SCALE, MARGIN);
  await webp(draw(model, trace(model, flat, hole), flat, shade), 86, `index/${o.id}`);

  // The same piece struck by lightning: every line alight.
  const lit = flatCamera(o, LIT, MARGIN);
  await webp(shine(trace(model, lit, hole), () => 1), 62, `lit/${o.id}`);

  rule(model, nearCorner(o));
  const [x0, y0, x1, y1] = o.box;
  const crop = [x0 - ROOM, y0 - ROOM, x1 - x0 + 2 * ROOM, y1 - y0 + 2 * ROOM].map((v) => Math.round(v * 10) / 10);
  const studio = studioCamera(o, crop, LONGEST / Math.max(crop[2], crop[3]));
  const large = await draw(model, trace(model, studio, hole), studio, shade).png().toBuffer();
  await webp(sharp(large), 86, `steel/${o.id}`);
  await webp(sharp(large).resize(SMALL), 84, `steel/${o.id}-s`);
  const small = studioCamera(o, crop, LIGHT / Math.max(crop[2], crop[3]));
  const view = trace(model, small, hole);
  for (let i = 0; i < LIGHT_FRAMES; i++) await webp(shine(view, climbing(i, o.hi[2])), 60, `light/${o.id}-${i}`);
  return { id: o.id, crop, margin: MARGIN };
}

if (isMainThread) {
  const records = JSON.parse(await readFile(RECORDS, "utf8"));
  const only = process.argv.slice(2);
  const queue = records.filter((o) => !only.length || only.includes(o.id));
  for (const folder of ["index", "lit", "steel", "light"]) await mkdir(`${ROOT}/${folder}`, { recursive: true });
  const next = async () => {
    for (let o = queue.shift(); o; o = queue.shift()) {
      const made = await new Promise((resolve, reject) => {
        new Worker(new URL(import.meta.url), { workerData: o }).once("message", resolve).once("error", reject);
      });
      o.crop = made.crop;
      o.iso[4] = made.margin;
      console.log(made.id);
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, Math.max(1, availableParallelism() >> 1)) }, next));
  if (!process.env.CUBE_OUT) await writeFile(RECORDS, `[\n${records.map((o) => JSON.stringify(o)).join(",\n")}\n]\n`);
} else {
  const models = JSON.parse(await readFile(`${SOURCE}/models.json`, "utf8"));
  parentPort.postMessage(await make(workerData, models[workerData.id]));
}
