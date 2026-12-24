import type { ObjectRecord } from "../objects";
import { nearCorner } from "./floor";
import { FRAGMENT, VERTEX } from "./shaders";

/** One model from models.json, kept as whole numbers so the file stays small. */
export interface ModelData {
  /** Triangle corners, in 0.1 mm. */
  p: number[];
  /** Surface and grain directions, × 100. */
  n: number[];
  t: number[];
  /** Mirroring sheets: origin (3), length (3), half width (3), taper. Metres. */
  q: number[][];
  /** Radius of the floor and its shadow, metres. */
  R: number;
  /** Overhead lamp: half width, half length, height. Metres. */
  L: number[];
}

export type Vec3 = [number, number, number];

/** A pose of the piece: how it is turned and where the eye is, seen from the piece. */
export interface Turn {
  A: Vec3[];
  C: number;
  S: number;
  eye: Vec3;
  /** The camera's right hand along the floor. */
  r: Vec3;
  /** Metres to pixels of the studio render, plus depth. */
  to(p: readonly number[]): Vec3;
}

export interface SolidPiece {
  data: ModelData;
  /** The studio camera's position. */
  eye: Vec3;
  /** The point the piece turns about. */
  c: Vec3;
}

interface Mesh {
  vao: WebGLVertexArrayObject;
  count: number;
}

interface Uploaded extends SolidPiece {
  mesh: Mesh;
  floor: Mesh;
  shadow: WebGLTexture;
}

const UNIFORMS = [
  "m0", "m1", "m2", "V", "S", "c", "A", "E", "Y", "L", "qo", "qe", "qh", "qk", "R", "nq", "K", "kind", "sh", "C", "hole", "F",
] as const;

type Uniform = (typeof UNIFORMS)[number];

/** What the shader does beyond plain satin steel. */
const PLAIN = 0;
const FLOOR = 1;
const SPECIAL: Record<string, number> = { wardrobe: 2, "ping-pong-table": 3, "coffee-table": 4 };

/** Camera position from its projection matrix. */
function eyeOf(M: number[]): Vec3 {
  const [a, b, c, , d, e, f, , g, h, i] = M;
  const D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const x = -M[3];
  const y = -M[7];
  const z = -M[11];
  return [
    ((e * i - f * h) * x + (c * h - b * i) * y + (b * f - c * e) * z) / D,
    ((f * g - d * i) * x + (a * i - c * g) * y + (c * d - a * f) * z) / D,
    ((d * h - e * g) * x + (b * g - a * h) * y + (a * e - b * d) * z) / D,
  ];
}

/** Yaw turns the piece on its spot, tilt moves the camera over it. */
export function turn(o: ObjectRecord, s: SolidPiece, yaw: number, tilt: number): Turn {
  const { eye: E, c } = s;
  const dx = c[0] - E[0];
  const dy = c[1] - E[1];
  const l = Math.hypot(dx, dy);
  const r: Vec3 = [dy / l, -dx / l, 0];
  const C = Math.cos(yaw);
  const S = Math.sin(yaw);
  const a = Math.cos(tilt);
  const b = Math.sin(tilt);
  const k = 1 - a;
  // Rows of the tilt about the line of the camera's right hand, then tilt × yaw.
  const T = [
    [a + r[0] * r[0] * k, r[0] * r[1] * k, r[1] * b],
    [r[0] * r[1] * k, a + r[1] * r[1] * k, -r[0] * b],
    [-r[1] * b, r[0] * b, a],
  ];
  const A = T.map((q): Vec3 => [q[0] * C + q[1] * S, -q[0] * S + q[1] * C, q[2]]);
  const e = [E[0] - c[0], E[1] - c[1], E[2] - c[2]];
  const eye = [0, 1, 2].map((j) => c[j] + A[0][j] * e[0] + A[1][j] * e[1] + A[2][j] * e[2]) as Vec3;
  const M = o.m;
  return {
    A,
    C,
    S,
    eye,
    r,
    to(p) {
      const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
      const q = A.map((row, i) => c[i] + row[0] * d[0] + row[1] * d[1] + row[2] * d[2]);
      const w = M[8] * q[0] + M[9] * q[1] + M[10] * q[2] + M[11];
      return [
        (M[0] * q[0] + M[1] * q[1] + M[2] * q[2] + M[3]) / w,
        (M[4] * q[0] + M[5] * q[1] + M[6] * q[2] + M[7]) / w,
        w,
      ];
    },
  };
}

/** Draws a piece as solid satin steel, in the camera of its studio photo. */
export class SolidRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly at = {} as Record<Uniform, WebGLUniformLocation | null>;
  private readonly pieces = new Map<string, Uploaded>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, preserveDrawingBuffer: false });
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    this.program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("The 3D view could not start");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader");
      gl.attachShader(this.program, shader);
    }
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(this.program) ?? "Program");
    }
    gl.useProgram(this.program);
    for (const name of UNIFORMS) this.at[name] = gl.getUniformLocation(this.program, name);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 1);
  }

  get(id: string): SolidPiece | undefined {
    return this.pieces.get(id);
  }

  add(o: ObjectRecord, data: ModelData, shadow: HTMLImageElement) {
    const { gl } = this;
    const G = data.R * 3.2;
    const floor = [-G, -G, 0, G, -G, 0, G, G, 0, -G, -G, 0, G, G, 0, -G, G, 0];
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, shadow);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.pieces.set(o.id, {
      data,
      eye: eyeOf(o.m),
      c: [0, 0, o.hi[2] / 2],
      mesh: this.mesh(
        data.p.map((v) => v * 1e-4),
        data.n.map((v) => v / 100),
        data.t.map((v) => v / 100),
      ),
      floor: this.mesh(
        floor,
        floor.map((_, i) => (i % 3 === 2 ? 1 : 0)),
        floor.map((_, i) => (i % 3 === 0 ? 1 : 0)),
      ),
      shadow: texture,
    });
  }

  /**
   * Left, top and scale place the studio render on a page of W × H; quality is device pixels per
   * CSS pixel and strands the number of looks each pixel takes at what it mirrors.
   */
  draw(o: ObjectRecord, t: Turn, left: number, top: number, scale: number, W: number, H: number, quality: number, strands: number) {
    const piece = this.pieces.get(o.id);
    if (!piece) return;
    const { gl, at, canvas } = this;
    const { data } = piece;
    const w = Math.round(W * quality);
    const h = Math.round(H * quality);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const M = o.m;
    gl.uniform4f(at.m0, M[0], M[1], M[2], M[3]);
    gl.uniform4f(at.m1, M[4], M[5], M[6], M[7]);
    gl.uniform4f(at.m2, M[8], M[9], M[10], M[11]);
    gl.uniform4f(at.V, left, top, scale, 0);
    gl.uniform2f(at.S, W, H);
    gl.uniform3f(at.c, ...piece.c);
    gl.uniformMatrix3fv(at.A, false, [0, 1, 2].flatMap((j) => t.A.map((row) => row[j])));
    gl.uniformMatrix2fv(at.Y, false, [t.C, t.S, -t.S, t.C]);
    gl.uniform3f(at.E, ...t.eye);
    gl.uniform2f(at.C, -t.r[1], t.r[0]);
    gl.uniform3f(at.L, data.L[0], data.L[1], data.L[2]);
    gl.uniform1f(at.R, data.R);
    gl.uniform2f(at.F, ...nearCorner(o));
    gl.uniform1i(at.nq, data.q.length);
    gl.uniform3fv(at.qo, data.q.flatMap((v) => v.slice(0, 3)));
    gl.uniform3fv(at.qe, data.q.flatMap((v) => v.slice(3, 6)));
    gl.uniform3fv(at.qh, data.q.flatMap((v) => v.slice(6, 9)));
    gl.uniform1fv(at.qk, data.q.map((v) => v[9]));
    gl.uniform1i(at.K, strands);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, piece.shadow);
    gl.uniform1i(at.sh, 0);
    gl.uniform1i(at.kind, SPECIAL[o.id] ?? PLAIN);
    // The coffee table's top sheet has the tray cut out of it.
    if (o.id === "coffee-table") gl.uniform1i(at.hole, data.q.findIndex((v) => v[2] > 0.3 && Math.abs(v[5]) < 0.01));
    gl.bindVertexArray(piece.mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, piece.mesh.count);
    gl.uniform1i(at.kind, FLOOR);
    gl.bindVertexArray(piece.floor.vao);
    gl.drawArrays(gl.TRIANGLES, 0, piece.floor.count);
  }

  private mesh(positions: number[], normals: number[], tangents: number[]): Mesh {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [name, values] of [
      ["p", positions],
      ["n", normals],
      ["t", tangents],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
      const location = gl.getAttribLocation(this.program, name);
      if (location < 0) continue;
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
    }
    return { vao, count: positions.length / 3 };
  }
}
