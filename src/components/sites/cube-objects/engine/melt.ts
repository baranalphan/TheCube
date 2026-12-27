import { makeTexture, Painter } from "./gl";
import { clamp, context2d, makeCanvas, type Rect } from "./util";

/** How far the light climbs, from the floor to the top. */
export const FULL = 1000;
const SOFT = 0.36;

type Picture = HTMLImageElement | HTMLCanvasElement;

/** Both pictures of a piece at the size they have on the screen, placed from the foot of the piece. */
export interface Skin {
  clear: Rect;
  steel: Rect;
  clearPicture: HTMLCanvasElement;
  steelPicture: HTMLCanvasElement;
  /** Grey map, as large as the steel: how high every point stands above the floor. */
  heights: Picture;
  soft: number;
  textures: WebGLTexture[] | null;
}

const FRAGMENT = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D B,S,T;uniform vec4 R;uniform vec2 Z;uniform float r,k,e0,gh;
void main(){
  vec4 b=texture(B,v);vec2 u=(v*Z-R.xy)/R.zw;vec4 s=u.x<0.||u.y<0.||u.x>1.||u.y>1.?vec4(0.):texture(S,u);
  float h=texture(T,clamp(u,0.,1.)).r,f=(r-h)/k,m=smoothstep(0.,.5,f),t=smoothstep(.16,1.,f);   // m: the steel is there; t: it has its own tone
  b*=mix(gh,1.,smoothstep(0.,1.,(e0*1.3-h)/.3));
  float a=s.a*m;vec3 c=mix(vec3(.985)*s.a,s.rgb,t)*m;                                           // it arrives as light and cools down to metal
  vec2 e=5./vec2(textureSize(S,0));float body=max(s.a,max(max(texture(S,u+e).a,texture(S,u-e).a),max(texture(S,u+vec2(e.x,-e.y)).a,texture(S,u+vec2(-e.x,e.y)).a)));
  o=vec4(c,a)+b*(1.-a)*(1.-mix(smoothstep(.2,.95,r/(1.+k)),smoothstep(.1,.8,f),smoothstep(.0,.3,body)));   // the haze in the openings goes evenly
}`;

const scaled = (picture: Picture, w: number, h: number, q: number) => {
  const canvas = makeCanvas(Math.round(w * q), Math.round(h * q));
  const context = context2d(canvas);
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
};

/**
 * From clear volume to steel. The light starts at the floor and climbs up through the piece; behind
 * it the metal stays. Without WebGL2, or on a very slow machine, the pictures fade into each other.
 */
export class Melt {
  private painter = new Painter(FRAGMENT, ["B", "S", "T", "R", "Z", "r", "k", "e0", "gh"]);

  constructor() {
    const { gl, uniforms: u } = this.painter;
    if (!gl || !u) return;
    gl.uniform1i(u.B, 0);
    gl.uniform1i(u.S, 1);
    gl.uniform1i(u.T, 2);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  simple() {
    this.painter.on = false;
  }

  skin(
    clearPicture: Picture,
    clear: Rect,
    steelPicture: Picture,
    steel: Rect,
    heights: Picture,
    q: number,
    soft = SOFT,
  ): Skin {
    return {
      clear,
      steel,
      heights,
      soft,
      clearPicture: scaled(clearPicture, clear[2], clear[3], q),
      steelPicture: scaled(steelPicture, steel[2], steel[3], q),
      textures: null,
    };
  }

  drop(skin: Skin | null) {
    if (!skin?.textures) return;
    skin.textures.forEach((t) => this.painter.gl?.deleteTexture(t));
    skin.textures = null;
  }

  /** light: 0 to FULL. grown: how much of the clear volume stands, 0 to 1. trace: what stays of the rest. */
  paint(c: CanvasRenderingContext2D, skin: Skin, x: number, y: number, light: number, alpha = 1, grown = 1, trace = 1) {
    const [a, b, w, h] = skin.clear;
    const [sa, sb, sw, sh] = skin.steel;
    const { gl, uniforms: u, canvas, on } = this.painter;
    c.globalAlpha = alpha;
    if (light <= 0 && grown >= 1) c.drawImage(skin.clearPicture, x + a, y + b, w, h);
    else if (light >= FULL - 0.5 && grown >= 1) c.drawImage(skin.steelPicture, x + sa, y + sb, sw, sh);
    else if (!on || !gl || !u) {
      const m = clamp(light / FULL, 0, 1);
      c.globalAlpha = alpha * grown * (1 - m);
      c.drawImage(skin.clearPicture, x + a, y + b, w, h);
      c.globalAlpha = alpha * grown * m;
      c.drawImage(skin.steelPicture, x + sa, y + sb, sw, sh);
    } else {
      const { width: cw, height: ch } = skin.clearPicture;
      skin.textures ??= [skin.clearPicture, skin.steelPicture, skin.heights].map((picture) =>
        makeTexture(gl, 0, gl.LINEAR, () =>
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture),
        ),
      );
      if (canvas.width < cw || canvas.height < ch) {
        canvas.width = Math.max(canvas.width, cw);
        canvas.height = Math.max(canvas.height, ch);
      }
      gl.viewport(0, canvas.height - ch, cw, ch);
      skin.textures.forEach((texture, n) => {
        gl.activeTexture(gl.TEXTURE0 + n);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(u.R, sa - a, sb - b, sw, sh);
      gl.uniform2f(u.Z, w, h);
      gl.uniform1f(u.k, skin.soft);
      gl.uniform1f(u.r, (light / FULL) * (1 + skin.soft));
      gl.uniform1f(u.e0, grown);
      gl.uniform1f(u.gh, trace);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      c.drawImage(canvas, 0, 0, cw, ch, x + a, y + b, w, h);
    }
    c.globalAlpha = 1;
  }

  dispose() {
    this.painter.dispose();
  }
}
