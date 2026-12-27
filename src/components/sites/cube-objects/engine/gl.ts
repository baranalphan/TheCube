type GL = WebGL2RenderingContext;

export type Uniforms<N extends string> = Record<N, WebGLUniformLocation | null>;

export function makeProgram<N extends string>(gl: GL, vertex: string, fragment: string, names: readonly N[]) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw Error("No shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? "Shader");
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? "Program");
  const uniforms = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) as Uniforms<N>;
  return { program, uniforms };
}

export function makeTexture(gl: GL, unit: number, filter: number, upload: () => void): WebGLTexture {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  upload();
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

const PICTURE_VERTEX = `#version 300 es
in vec2 a;out vec2 v;void main(){v=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}`;

/** One rectangle over a canvas of its own. `on` is false where WebGL2 is missing or was lost. */
export class Painter<N extends string> {
  readonly canvas = document.createElement("canvas");
  readonly gl: GL | null;
  readonly uniforms: Uniforms<N> | null = null;
  on = false;

  constructor(fragment: string, names: readonly N[]) {
    const gl = this.canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    this.gl = gl;
    if (!gl) return;
    try {
      const { program, uniforms } = makeProgram(gl, PICTURE_VERTEX, fragment, names);
      this.uniforms = uniforms;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(program, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this.on = true;
      this.canvas.addEventListener("webglcontextlost", () => (this.on = false));
    } catch {
      this.on = false;
    }
  }

  dispose() {
    this.on = false;
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
