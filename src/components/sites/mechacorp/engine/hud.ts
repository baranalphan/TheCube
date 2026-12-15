export type ReticleState = "ground" | "product" | "text";

export interface ScreenRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

/** Four-digit centimetre readout: 0602, −0124. */
export function padCoord(cm: number): string {
  const n = Math.round(cm);
  return `${n < 0 ? "−" : ""}${String(Math.abs(n)).padStart(4, "0")}`;
}

function place(e: HTMLElement, x: number, y: number) {
  e.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
}

function setText(e: HTMLElement, text: string) {
  if (e.textContent !== text) e.textContent = text;
}

/**
 * Screen-space instruments over the canvas: the pointer reticle and its coordinates, ruler
 * figures, pinned readings, and the showcase frame with its hotspots and letterbox.
 */
export class Hud {
  readonly root: HTMLElement;
  private reticleEl: HTMLElement;
  private reticleLabel: HTMLElement;
  private ticks = new Map<string, HTMLElement>();
  private touched = new Set<string>();
  private reads: HTMLElement[];
  private frameEl: HTMLElement;
  private frameName: HTMLElement;
  private frameDims: HTMLElement;
  private spotEls: HTMLElement[] = [];
  private spotLines: SVGPathElement;
  private spotSvg: SVGSVGElement;
  private spotRead: HTMLElement;
  private dimEls: HTMLElement[];

  constructor(container: HTMLElement) {
    this.root = make("div", "hs-hud", container);
    this.root.setAttribute("aria-hidden", "true");
    this.root.dataset.showcase = "false";

    this.reads = [0, 1].map(() => make("span", "", make("span", "hs-read", this.root)));

    this.frameEl = make("div", "hs-frame", this.root);
    for (const c of ["tl", "tr", "bl", "br"]) make("i", `hs-fc hs-fc-${c}`, this.frameEl);
    this.frameName = make("span", "hs-frame-name", this.frameEl);
    this.frameDims = make("span", "hs-frame-dims", this.frameEl);

    this.spotSvg = document.createElementNS(SVG_NS, "svg");
    this.spotSvg.setAttribute("class", "hs-spot-lines");
    this.spotLines = document.createElementNS(SVG_NS, "path");
    this.spotSvg.appendChild(this.spotLines);
    this.root.appendChild(this.spotSvg);
    this.spotRead = make("span", "hs-spot-read", this.root);
    this.dimEls = [0, 1, 2].map(() => make("span", "", make("span", "hs-dim", this.root)));

    this.reticleEl = make("div", "hs-reticle", this.root);
    for (const c of ["tl", "tr", "bl", "br"]) make("i", `hs-rc hs-rc-${c}`, this.reticleEl);
    make("b", "hs-rc-dot", this.reticleEl);
    this.reticleLabel = make("span", "hs-reticle-label", this.root);
  }

  setShowcase(open: boolean) {
    this.root.dataset.showcase = String(open);
  }

  /** The pointer reticle; `coords` are plan centimetres (x, y) or null off the ground. */
  reticle(x: number, y: number, coords: [number, number] | null, state: ReticleState | null, hint?: string) {
    const on = state !== null;
    this.reticleEl.dataset.on = this.reticleLabel.dataset.on = String(on);
    if (!on) return;
    this.reticleEl.dataset.state = state;
    place(this.reticleEl, x, y);
    place(this.reticleLabel, x, y);
    setText(this.reticleLabel, hint ?? (coords ? `x ${padCoord(coords[0])} · y ${padCoord(coords[1])}` : "x — · y —"));
  }

  beginTicks() {
    this.touched.clear();
  }

  tick(key: string, x: number, y: number, text: string, alpha: number) {
    let e = this.ticks.get(key);
    if (!e) {
      e = make("span", "hs-tick", this.root);
      this.ticks.set(key, e);
    }
    this.touched.add(key);
    setText(e, text);
    place(e, x, y);
    e.style.opacity = alpha.toFixed(3);
  }

  endTicks() {
    for (const [key, e] of this.ticks) if (!this.touched.has(key)) e.style.opacity = "0";
  }

  read(i: 0 | 1, x: number, y: number, text: string, alpha: number) {
    const chip = this.reads[i];
    const e = chip.parentElement!;
    if (alpha < 0.01) {
      e.style.opacity = "0";
      return;
    }
    setText(chip, text);
    place(e, x, y);
    e.style.opacity = alpha.toFixed(3);
  }

  /** Bracket frame around the product with its name above and size below. */
  frame(rect: ScreenRect | null, name: string, dims: string, weight: number) {
    const e = this.frameEl;
    if (!rect || weight < 0.01) {
      e.style.opacity = "0";
      return;
    }
    // The brackets start wide and close in on the product as the view settles.
    const grow = (1 - weight) * 60;
    e.style.left = `${Math.round(rect.x0 - grow)}px`;
    e.style.top = `${Math.round(rect.y0 - grow)}px`;
    e.style.width = `${Math.round(rect.x1 - rect.x0 + grow * 2)}px`;
    e.style.height = `${Math.round(rect.y1 - rect.y0 + grow * 2)}px`;
    e.style.opacity = weight.toFixed(3);
    setText(this.frameName, name);
    setText(this.frameDims, dims);
  }

  /** Dimension figures (centimetres) at the middle of each dimension line. */
  dims(points: { x: number; y: number; text: string }[], alpha: number) {
    this.dimEls.forEach((chip, i) => {
      const e = chip.parentElement!;
      const p = points[i];
      if (!p || alpha < 0.01) {
        e.style.opacity = "0";
        return;
      }
      setText(chip, p.text);
      place(e, p.x, p.y);
      e.style.opacity = alpha.toFixed(3);
    });
  }

  /** Hotspot squares joined by a dashed line; the last one carries a live screen readout. */
  spots(points: { x: number; y: number; label: string }[], w: number, h: number, alpha: number) {
    while (this.spotEls.length < points.length) this.spotEls.push(make("span", "hs-spot", this.root));
    this.spotEls.forEach((e, i) => {
      const p = points[i];
      if (!p || alpha < 0.01) {
        e.style.opacity = "0";
        return;
      }
      const tag = `${String(i + 1).padStart(2, "0")} ${p.label.toUpperCase()}`;
      if (e.dataset.n !== tag) e.dataset.n = tag;
      place(e, p.x, p.y);
      e.style.opacity = alpha.toFixed(3);
    });
    this.spotSvg.style.opacity = alpha.toFixed(3);
    this.spotLines.setAttribute("d", points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" "));
    const last = points[points.length - 1];
    if (!last || alpha < 0.01) {
      this.spotRead.style.opacity = "0";
      return;
    }
    setText(this.spotRead, `${(last.x / w).toFixed(3)} ${(last.y / h).toFixed(3)}`);
    place(this.spotRead, last.x, last.y);
    this.spotRead.style.opacity = alpha.toFixed(3);
  }

  dispose() {
    this.root.remove();
  }
}
