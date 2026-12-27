import { makeTexture, Painter } from "./gl";
import type { Rect, Vec3 } from "./util";

const MOST = 16;

const FRAGMENT = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D A,I;uniform vec2 W;uniform vec3 T;uniform vec4 D;uniform float lv[${MOST}],gh;
void main(){
  vec2 u=((v*W-T.yz)/T.x-D.xy)/D.zw;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.){o=vec4(0.);return;}
  vec4 c=texture(A,u),h=texture(I,u);float L=lv[int(h.g*255.+.5)];if(L<0.){o=vec4(0.);return;}
  float f=(L*1.3-h.r)/.3;o=c*mix(gh,1.,smoothstep(0.,1.,f));
}`;

/** All clear volumes of the first page in one draw, each able to sink into the floor and grow again. */
export class Volumes {
  private painter = new Painter(FRAGMENT, ["A", "I", "W", "T", "D", "lv", "gh"]);
  private picture: HTMLCanvasElement | null = null;
  private textures: WebGLTexture[] = [];

  constructor() {
    const { gl, uniforms: u } = this.painter;
    if (!gl || !u) return;
    gl.uniform1i(u.A, 0);
    gl.uniform1i(u.I, 1);
  }

  /** map: for every point the height (red) and the number of the piece (green), from 1. */
  load(picture: HTMLCanvasElement, map: Uint8Array, w: number, h: number) {
    this.picture = picture;
    const { gl, on } = this.painter;
    if (!gl || !on) return;
    this.textures.forEach((t) => gl.deleteTexture(t));
    this.textures = [
      makeTexture(gl, 0, gl.LINEAR, () => {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      }),
      makeTexture(gl, 1, gl.NEAREST, () => {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, map);
      }),
    ];
  }

  /** grown: how much of each piece stands, 0 to 1; -1 where it is drawn elsewhere. trace: what stays of the rest. */
  draw(
    k: CanvasRenderingContext2D,
    page: HTMLCanvasElement,
    W: number,
    H: number,
    camera: Vec3,
    at: Rect,
    grown: number[],
    trace: number,
  ) {
    const { gl, uniforms: u, canvas, on } = this.painter;
    if (!on || !gl || !u) {
      if (!this.picture) return;
      k.save();
      k.globalAlpha = Math.max(trace, grown.slice(1).reduce((a, b) => a + Math.max(0, b), 0) / (grown.length - 1));
      k.transform(camera[0], 0, 0, camera[0], camera[1], camera[2]);
      k.drawImage(this.picture, ...at);
      k.restore();
      return;
    }
    if (canvas.width !== page.width || canvas.height !== page.height) {
      canvas.width = page.width;
      canvas.height = page.height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.W, W, H);
    gl.uniform3f(u.T, ...camera);
    gl.uniform4f(u.D, ...at);
    gl.uniform1fv(u.lv, new Float32Array([...grown, ...Array<number>(MOST - grown.length).fill(0)]));
    gl.uniform1f(u.gh, trace);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    k.drawImage(canvas, 0, 0, W, H);
  }

  dispose() {
    this.painter.dispose();
  }
}
