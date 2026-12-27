import { makeProgram, makeTexture } from "./gl";
import type { Piece } from "./piece";
import { MAX_SHEETS, STEEL_FRAGMENT, STEEL_VERTEX } from "./shaders";
import type { Vec3 } from "./util";

/** One piece of models.json. Lengths in p are tenths of a millimetre, directions in n and t hundredths. */
export interface Model {
  p: number[];
  n: number[];
  t: number[];
  /** Metal sheets: start, long edge, half of the cross edge, taper. */
  q: number[][];
  /** Radius of the shadow, metres. */
  R: number;
  /** Only with a drawer: its first corner and its first sheet. */
  mv?: number;
  mq?: number;
}

interface Mesh {
  array: WebGLVertexArrayObject;
  count: number;
}

export interface SolidModel {
  model: Model;
  body: Mesh;
  floor: Mesh;
  shadow: WebGLTexture;
  eye: Vec3;
  centre: Vec3;
  /** The sheet with an opening, or -1. */
  hole: number;
  /** How far the drawer is out, metres. */
  out: number;
}

/** The camera after the piece was turned and the view tilted. */
export interface Turned {
  A: number[][];
  C: number;
  S: number;
  eye: Vec3;
  right: Vec3;
  to(p: Vec3): Vec3;
}

/** Where the studio picture lies on the page: left, top, scale, and the size of the page. */
export interface Placing {
  left: number;
  top: number;
  k: number;
  W: number;
  H: number;
}

const COPY_VERTEX = `#version 300 es
void main(){vec2 a=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(a*4.-1.,0.,1.);}`;
const COPY_FRAGMENT = `#version 300 es
precision highp float;uniform sampler2D a;out vec4 o;void main(){o=vec4(texelFetch(a,ivec2(gl_FragCoord.xy),0).rgb,1.);}`;

/** Finish of the shader: 0 plain, then those with details of their own. */
const finish = (id: string) =>
  id.startsWith("wardrobe") ? 2 : id === "ping-pong-table" ? 3 : id === "coffee-table" ? 4 : 0;

const COOL = new Set(["armchair-2", "mini-console", "workstation"]);

/** Where the studio camera stands. */
function eyeOf([a, b, c, u, d, e, f, v, g, h, i, w]: number[]): Vec3 {
  const D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const [x, y, z] = [-u, -v, -w];
  return [
    ((e * i - f * h) * x + (c * h - b * i) * y + (b * f - c * e) * z) / D,
    ((f * g - d * i) * x + (a * i - c * g) * y + (c * d - a * f) * z) / D,
    ((d * h - e * g) * x + (b * g - a * h) * y + (a * e - b * d) * z) / D,
  ];
}

/** Low-discrepancy numbers, to move each averaged picture by part of a pixel. */
const halton = (index: number, base: number) => {
  let f = 1;
  let r = 0;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    f /= base;
    r += f * (i % base);
  }
  return r;
};

/** yaw turns the piece on its spot, tilt moves the camera over it. */
export function turned(
  { record: { m: M } }: Piece,
  { eye: E, centre: c }: SolidModel,
  yaw: number,
  tilt: number,
): Turned {
  const dx = c[0] - E[0];
  const dy = c[1] - E[1];
  const l = Math.hypot(dx, dy);
  const r: Vec3 = [dy / l, -dx / l, 0];
  const C = Math.cos(yaw);
  const S = Math.sin(yaw);
  const a = Math.cos(tilt);
  const b = Math.sin(tilt);
  const k = 1 - a;
  // About the line of the camera's right hand, row by row; then tilt × yaw.
  const T = [
    a + r[0] * r[0] * k,
    r[0] * r[1] * k,
    r[1] * b,
    r[0] * r[1] * k,
    a + r[1] * r[1] * k,
    -r[0] * b,
    -r[1] * b,
    r[0] * b,
    a,
  ];
  const A = [0, 1, 2].map((i) => [T[i * 3] * C + T[i * 3 + 1] * S, -T[i * 3] * S + T[i * 3 + 1] * C, T[i * 3 + 2]]);
  const e = [E[0] - c[0], E[1] - c[1], E[2] - c[2]];
  const eye = [0, 1, 2].map((j) => c[j] + A[0][j] * e[0] + A[1][j] * e[1] + A[2][j] * e[2]) as Vec3;
  return {
    A,
    C,
    S,
    eye,
    right: r,
    to(p) {
      const q = [0, 1, 2].map(
        (i) => c[i] + A[i][0] * (p[0] - c[0]) + A[i][1] * (p[1] - c[1]) + A[i][2] * (p[2] - c[2]),
      );
      const w = M[8] * q[0] + M[9] * q[1] + M[10] * q[2] + M[11];
      return [
        (M[0] * q[0] + M[1] * q[1] + M[2] * q[2] + M[3]) / w,
        (M[4] * q[0] + M[5] * q[1] + M[6] * q[2] + M[7]) / w,
        w,
      ];
    },
  };
}

/**
 * The pieces as solid steel, in true size, lit like the studio photos. While something turns, every
 * frame is one quick picture. At rest many pictures with slightly different rays are averaged, until
 * the view is as smooth as a render. Throws where WebGL2 is missing.
 */
export class Solid {
  private gl: WebGL2RenderingContext;
  private steel;
  private copier;
  private none: WebGLVertexArrayObject;
  private floats: unknown;
  private tick = 0;
  private one: Target | null = null;
  private sum: Target | null = null;
  private averaged = 0;
  private fw = 0;
  private fh = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
    if (!gl) throw Error("No WebGL2");
    this.gl = gl;
    this.steel = makeProgram(gl, STEEL_VERTEX, STEEL_FRAGMENT, [
      ...(["m0", "m1", "m2", "V", "S", "J", "c", "O", "A", "E", "Y", "qo", "qe", "qh"] as const),
      ...(["qk", "R", "nq", "K", "kind", "sh", "C", "Z", "hole", "G", "seed", "hue"] as const),
    ]);
    this.copier = makeProgram(gl, COPY_VERTEX, COPY_FRAGMENT, ["a"]);
    this.none = gl.createVertexArray();
    this.floats = gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
    gl.clearColor(0.9333, 0.9333, 0.9255, 1);
  }

  private mesh(p: number[], n: number[], t: number[], movesFrom?: number): Mesh {
    const { gl } = this;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const count = p.length / 3;
    const moves = new Float32Array(count);
    if (movesFrom !== undefined) moves.fill(1, movesFrom);
    for (const [name, data, width] of [
      ["p", p, 3],
      ["n", n, 3],
      ["t", t, 3],
      ["g", moves, 1],
    ] as const) {
      const at = gl.getAttribLocation(this.steel.program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      if (at < 0) continue;
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, width, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    return { array, count };
  }

  add({ record }: Piece, model: Model, shadow: HTMLImageElement): SolidModel {
    const { gl } = this;
    const g = model.R * 3.2;
    const floor = [-g, -g, 0, g, -g, 0, g, g, 0, -g, -g, 0, g, g, 0, -g, g, 0];
    return {
      model,
      body: this.mesh(
        model.p.map((v) => v * 1e-4),
        model.n.map((v) => v / 100),
        model.t.map((v) => v / 100),
        model.mv,
      ),
      floor: this.mesh(
        floor,
        floor.map((_, i) => (i % 3 === 2 ? 1 : 0)),
        floor.map((_, i) => (i % 3 ? 0 : 1)),
      ),
      shadow: makeTexture(gl, 0, gl.LINEAR, () =>
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadow),
      ),
      eye: eyeOf(record.m),
      centre: [0, 0, record.hi[2] / 2],
      hole: model.q.findIndex((v) => v[2] > 0.34 && Math.abs(v[5]) < 0.01),
      out: 0,
    };
  }

  private size(w: number, h: number) {
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
  }

  private scene(
    piece: Piece,
    s: SolidModel,
    t: Turned,
    at: Placing,
    rays: number,
    seed: number,
    jx: number,
    jy: number,
    w: number,
    h: number,
  ) {
    const { gl } = this;
    const { program, uniforms: u } = this.steel;
    const { m: M, hi, id } = piece.record;
    const { model } = s;
    const { A } = t;
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(u.m0, M[0], M[1], M[2], M[3]);
    gl.uniform4f(u.m1, M[4], M[5], M[6], M[7]);
    gl.uniform4f(u.m2, M[8], M[9], M[10], M[11]);
    gl.uniform4f(u.V, at.left, at.top, at.k, 0);
    gl.uniform2f(u.S, at.W, at.H);
    gl.uniform2f(u.J, (jx * 2) / w, (jy * 2) / h);
    gl.uniform3f(u.c, ...s.centre);
    gl.uniform1f(u.seed, seed);
    gl.uniformMatrix3fv(
      u.A,
      false,
      [0, 1, 2].flatMap((j) => [A[0][j], A[1][j], A[2][j]]),
    );
    gl.uniformMatrix2fv(u.Y, false, [t.C, t.S, -t.S, t.C]);
    gl.uniform3f(u.E, ...t.eye);
    gl.uniform2f(u.C, -t.right[1], t.right[0]);
    gl.uniform1f(u.R, model.R);
    gl.uniform2f(u.G, piece.X, piece.Y);
    gl.uniform2f(u.Z, Math.hypot(hi[0], hi[1]), hi[2]);
    // The sheets of an open drawer have moved with it.
    const first = model.mq ?? model.q.length;
    const sheets = model.q.slice(0, MAX_SHEETS).map((v, i) => (i < first ? v : [v[0], v[1] - s.out, ...v.slice(2)]));
    const cool = COOL.has(id);
    gl.uniform3f(u.hue, cool ? 0.978 : 0.995, cool ? 0.99 : 0.997, cool ? 1 : 0.992);
    gl.uniform1i(u.nq, sheets.length);
    gl.uniform3fv(
      u.qo,
      sheets.flatMap((v) => v.slice(0, 3)),
    );
    gl.uniform3fv(
      u.qe,
      sheets.flatMap((v) => v.slice(3, 6)),
    );
    gl.uniform3fv(
      u.qh,
      sheets.flatMap((v) => v.slice(6, 9)),
    );
    gl.uniform1fv(
      u.qk,
      sheets.map((v) => v[9]),
    );
    gl.uniform1i(u.K, rays);
    gl.uniform3f(u.O, 0, -s.out, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, s.shadow);
    gl.uniform1i(u.sh, 0);
    gl.uniform1i(u.kind, finish(id));
    gl.uniform1i(u.hole, s.hole);
    gl.bindVertexArray(s.body.array);
    gl.drawArrays(gl.TRIANGLES, 0, s.body.count);
    gl.uniform1i(u.kind, 1);
    gl.uniform3f(u.O, 0, 0, 0);
    gl.bindVertexArray(s.floor.array);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  /** One quick picture. Each uses other samples, so no pattern can be seen while it moves. */
  draw(piece: Piece, s: SolidModel, t: Turned, at: Placing, q: number, rays: number) {
    this.size(Math.round(at.W * q), Math.round(at.H * q));
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    this.tick = (this.tick + 1) % 64;
    this.scene(piece, s, t, at, rays, this.tick, 0, 0, this.canvas.width, this.canvas.height);
  }

  private target(format: number, depth: boolean): Target | null {
    const { gl, fw, fh } = this;
    const texture = makeTexture(gl, 0, gl.NEAREST, () => gl.texStorage2D(gl.TEXTURE_2D, 1, format, fw, fh));
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    let buffer: WebGLRenderbuffer | null = null;
    if (depth) {
      buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, fw, fh);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer);
    }
    const target = { texture, frame, buffer };
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return target;
    this.free(target);
    return null;
  }

  private free(target: Target | null) {
    if (!target) return;
    this.gl.deleteTexture(target.texture);
    this.gl.deleteFramebuffer(target.frame);
    this.gl.deleteRenderbuffer(target.buffer);
  }

  private copy(texture: WebGLTexture) {
    const { gl } = this;
    gl.useProgram(this.copier.program);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(this.copier.uniforms.a, 0);
    gl.bindVertexArray(this.none);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Adds one picture to the average and returns how many it holds; 0 where the machine cannot do it. */
  rest(first: boolean, piece: Piece, s: SolidModel, t: Turned, at: Placing, q: number, rays: number): number {
    if (!this.floats) return 0;
    const { gl } = this;
    const w = Math.round(at.W * q);
    const h = Math.round(at.H * q);
    if (!this.sum || !this.one || this.fw !== w || this.fh !== h) {
      this.free(this.one);
      this.free(this.sum);
      this.fw = w;
      this.fh = h;
      this.one = this.target(gl.RGBA8, true);
      this.sum = this.target(gl.RGBA16F, false);
      this.averaged = 0;
      if (!this.one || !this.sum) {
        this.free(this.one);
        this.free(this.sum);
        this.one = this.sum = null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return 0;
      }
    }
    if (first) this.averaged = 0;
    const n = ++this.averaged;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.one.frame);
    this.scene(piece, s, t, at, rays, n, halton(n, 2) - 0.5, halton(n, 3) - 0.5, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.frame);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.BLEND);
    gl.blendColor(0, 0, 0, 1 / n);
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    this.copy(this.one.texture);
    gl.disable(gl.BLEND);
    return n;
  }

  /** Puts the average on the page. */
  show() {
    if (!this.sum) return;
    const { gl } = this;
    this.size(this.fw, this.fh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    this.copy(this.sum.texture);
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

interface Target {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  buffer: WebGLRenderbuffer | null;
}
