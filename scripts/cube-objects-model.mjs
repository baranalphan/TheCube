/** Reads the measured models of the pieces and looks at them through the cameras of the site's pictures. */

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---- cameras: to(p) gives pixels and depth, floor(x, y) the point of the floor under a pixel

/** The parallel view of the line-up: the floor's squares are twice as wide as high. */
export function flatCamera(o, scale, margin) {
  const k = Math.SQRT1_2;
  const h = Math.sqrt(3) / 2;
  const [u0, u1, v0, v1] = o.iso;
  const left = u0 - margin;
  const top = v1 + margin;
  return {
    width: Math.round((u1 - u0 + 2 * margin) * scale),
    height: Math.round((v1 - v0 + 2 * margin) * scale),
    right: [k, -k, 0],
    up: [k / 2, k / 2, h],
    ahead: () => [h * k, h * k, -0.5],
    to: ([x, y, z]) => [((x - y) * k - left) * scale, (top - (x + y) * k * 0.5 - z * h) * scale, 1, (x + y) * h * k - z * 0.5],
    floor(px, py) {
      const d = (px / scale + left) / k;
      const s = (top - py / scale) / (k * 0.5);
      return [(s + d) / 2, (s - d) / 2];
    },
  };
}

/** The camera of the studio photo, a 3 × 4 matrix. */
export function studioCamera(o, crop, scale) {
  const M = o.m;
  const rows = [M.slice(0, 3), M.slice(4, 7), M.slice(8, 11)];
  const [a, b, c] = rows;
  const D = dot(a, cross(b, c));
  const off = [-M[3], -M[7], -M[11]];
  const columns = [cross(b, c), cross(c, a), cross(a, b)];
  const eye = [0, 1, 2].map((i) => (columns[0][i] * off[0] + columns[1][i] * off[1] + columns[2][i] * off[2]) / D);
  const middle = [0, 0, o.hi[2] / 2];
  const look = unit(middle.map((v, i) => v - eye[i]));
  const right = unit(cross(look, [0, 0, 1]));
  const far = 1 / Math.hypot(...c);
  return {
    width: Math.round(crop[2] * scale),
    height: Math.round(crop[3] * scale),
    right,
    up: cross(right, look),
    ahead: (p) => unit(p.map((v, i) => v - eye[i])),
    to(p) {
      const w = dot(c, p) + M[11];
      return [((dot(a, p) + M[3]) / w - crop[0]) * scale, ((dot(b, p) + M[7]) / w - crop[1]) * scale, 1 / w, w * far];
    },
    floor(px, py) {
      const X = px / scale + crop[0];
      const Y = py / scale + crop[1];
      const [p, q, r] = [a[0] - X * c[0], a[1] - X * c[1], X * M[11] - M[3]];
      const [s, t, u] = [b[0] - Y * c[0], b[1] - Y * c[1], Y * M[11] - M[7]];
      const d = p * t - q * s;
      const x = (r * t - q * u) / d;
      const y = (p * u - r * s) / d;
      return c[0] * x + c[1] * y + M[11] > 0 ? [x, y] : null;
    },
  };
}

// ---- the model: triangles, the flat faces they form, and the edges between those

export function readModel(data) {
  const corners = [];
  for (let i = 0; i < data.p.length; i += 3) corners.push([data.p[i] * 1e-4, data.p[i + 1] * 1e-4, data.p[i + 2] * 1e-4]);
  const faces = new Map();
  const triangles = [];
  for (let i = 0; i < corners.length; i += 3) {
    const p = corners.slice(i, i + 3);
    const e = cross(p[1].map((v, j) => v - p[0][j]), p[2].map((v, j) => v - p[0][j]));
    if (Math.hypot(...e) < 1e-10) continue;
    let n = unit(e);
    const given = data.n.slice(i * 3, i * 3 + 3);
    if (dot(n, given) < 0) n = n.map((v) => -v);
    const key = [...n.map((v) => Math.round(v * 60)), Math.round(dot(n, p[0]) * 1500)].join();
    if (!faces.has(key)) {
      const slab = [0, 1, 2].find((j) => Math.abs(n[j]) > 0.985);
      const a = slab === undefined ? unit(cross([0, 0, 1], n)) : slab === 0 ? [0, 1, 0] : [1, 0, 0];
      const b = slab === undefined ? cross(n, a) : slab === 2 ? [0, 1, 0] : [0, 0, 1];
      faces.set(key, { n, a, b, level: slab !== undefined, lo: [1e9, 1e9], hi: [-1e9, -1e9] });
    }
    const face = faces.get(key);
    for (const q of p) {
      for (const [j, axis] of [face.a, face.b].entries()) {
        face.lo[j] = Math.min(face.lo[j], dot(axis, q));
        face.hi[j] = Math.max(face.hi[j], dot(axis, q));
      }
    }
    triangles.push({ p, face, ids: [0, 1, 2].map((j) => data.p.slice((i + j) * 3, (i + j) * 3 + 3).join()) });
  }
  for (const face of faces.values()) {
    face.meshed = Math.min(face.hi[0] - face.lo[0], face.hi[1] - face.lo[1]) > 0.05;
    // Level and upright faces share the squares of the floor; a sloping one counts from its foot.
    face.from = face.level ? [0, 0] : [0, face.lo[1]];
  }
  const edges = new Map();
  for (const t of triangles) {
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
      const key = [t.ids[i], t.ids[j]].sort().join("|");
      if (!edges.has(key)) edges.set(key, { p: t.p[i], q: t.p[j], faces: [] });
      edges.get(key).faces.push(t.face);
    }
  }
  const list = [...edges.values()];
  for (const e of list) e.sharp = e.faces.length < 2 || e.faces.some((g) => dot(g.n, e.faces[0].n) < 0.8);
  const sheets = data.q.map((v) => {
    const e = v.slice(3, 6);
    const h = v.slice(6, 9);
    return { o: v.slice(0, 3), e, h, k: v[9], n: cross(e, h), ee: dot(e, e), hh: dot(h, h) };
  });
  return { triangles, edges: list, sheets };
}

/** What a view shows: the nearest triangle at every sample, with `fine` samples along each side of a pixel. */
export function look(model, camera, fine) {
  const { width, height } = camera;
  const W = width * fine;
  const H = height * fine;
  const depth = new Float32Array(W * H).fill(Infinity);
  const seen = new Int32Array(W * H).fill(-1);
  const set = model.triangles.map((t) => {
    const s = t.p.map((p) => camera.to(p)).map(([x, y, i, d]) => [x * fine, y * fine, i, d]);
    const area = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]);
    return { ...t, s, area };
  });
  const weights = (t, x, y) => {
    const [a, b, c] = t.s;
    const u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / t.area;
    const v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / t.area;
    return [u, v, 1 - u - v];
  };
  const point = (t, x, y) => {
    const w = weights(t, x, y).map((v, i) => v * t.s[i][2]);
    const sum = w[0] + w[1] + w[2];
    return [0, 1, 2].map((i) => (w[0] * t.p[0][i] + w[1] * t.p[1][i] + w[2] * t.p[2][i]) / sum);
  };
  set.forEach((t, index) => {
    if (Math.abs(t.area) < 1e-6) return;
    const ys = t.s.map((v) => v[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(H - 1, Math.ceil(Math.max(...ys))); y++) {
      let x0 = Infinity;
      let x1 = -Infinity;
      for (const [a, b] of [[t.s[0], t.s[1]], [t.s[1], t.s[2]], [t.s[2], t.s[0]]]) {
        // Where this side runs between the top and the bottom of the row.
        const d = b[1] - a[1];
        for (const h of [y, y + 1]) {
          const f = Math.abs(d) < 1e-9 ? 0 : clamp((h - a[1]) / d);
          x0 = Math.min(x0, a[0] + (b[0] - a[0]) * f);
          x1 = Math.max(x1, a[0] + (b[0] - a[0]) * f);
        }
      }
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, Math.ceil(x1)); x++) {
        const w = weights(t, x + 0.5, y + 0.5);
        if (w[0] < -1e-7 || w[1] < -1e-7 || w[2] < -1e-7) continue;
        const inv = w[0] * t.s[0][2] + w[1] * t.s[1][2] + w[2] * t.s[2][2];
        const d = (w[0] * t.s[0][2] * t.s[0][3] + w[1] * t.s[1][2] * t.s[1][3] + w[2] * t.s[2][2] * t.s[2][3]) / inv;
        const at = y * W + x;
        if (d < depth[at]) {
          depth[at] = d;
          seen[at] = index;
        }
      }
    }
  });
  return { W, H, width, height, depth, seen, set, point };
}
