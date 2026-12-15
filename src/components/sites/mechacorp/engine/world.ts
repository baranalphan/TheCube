import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { AssetCache } from "./assets";
import { CameraRig } from "./camera";
import {
  asset,
  dealLabel,
  dealTerrain,
  loadSceneConfig,
  QUADRANT_SIGNS,
  type Deal,
  type EnvironmentConfig,
  type Mode,
  type ProductConfig,
  type SceneConfig,
} from "./config";
import { Detector, type Detection } from "./detect";
import { Product } from "./product";
import type { FloorUniforms } from "./materials";
import { NeonPass } from "./neon";
import { Hud, padCoord, type ScreenRect } from "./hud";
import { GroundOverlay } from "./overlay";
import { Quadrant } from "./quadrant";
import { TextPanel, textFamily } from "./texts";

const DEG = Math.PI / 180;
const FULL_REVEAL = 1000;
const MAX_RADIUS = 15;

export type CursorKind = "none" | "text" | "product" | "ground";

export interface WorldEvents {
  onProgress(ratio: number): void;
  onReady(): void;
  onLabel(label: string): void;
  onDealRing(state: "on" | "held" | "off", progress: number): void;
  onCursor(kind: CursorKind): void;
  /** The showcase opened or closed, or the product or its finish changed. */
  onShowcase(state: ShowcaseState): void;
  onError(error: Error): void;
}

export interface ShowcaseState {
  open: boolean;
  finish: number;
  index: number;
  products: ProductConfig[];
}

interface Palette {
  floor: THREE.Color;
  line: THREE.Color;
  glow: number;
  axes: THREE.Color;
  text: THREE.Color;
  clear: THREE.Color;
}

const PALETTES: Record<Mode, Palette> = {
  dark: {
    floor: new THREE.Color("#101010"),
    line: new THREE.Color("#2b2b2b"),
    glow: 0.9,
    axes: new THREE.Color("#ffffff"),
    text: new THREE.Color("#ffffff"),
    clear: new THREE.Color("#000000"),
  },
  neon: {
    floor: new THREE.Color("#050505"),
    line: new THREE.Color("#050505"),
    glow: 0.9,
    axes: new THREE.Color("#ffffff"),
    text: new THREE.Color("#5cff95"),
    clear: new THREE.Color("#000000"),
  },
  light: {
    floor: new THREE.Color("#e9e6e0"),
    line: new THREE.Color("#9c9a94"),
    glow: 0.62,
    axes: new THREE.Color("#3a3a3a"),
    text: new THREE.Color("#000000"),
    clear: new THREE.Color("#f2f2ee"),
  },
};

function easeInOut(t: number) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuad(t: number) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - (1 - x) * (1 - x);
}

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/** Rulers reach this far along each axis, in scene units (about 27 m either way). */
const RULER_REACH = 16;

/**
 * The showcase scene: an isometric field where the product stands on graduated axes while
 * terrain sets drift past it. The pointer carries a plan-coordinate reticle, a ground click pins
 * a reading on the rulers, and a click on the product opens a cinematic close-up with its specs.
 */
export class World {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private overlayScene = new THREE.Scene();
  private rig: CameraRig;
  private assets: AssetCache;
  private config!: SceneConfig;
  private products: Product[] = [];
  private current = 0;
  /** Scene units per metre, eased between products so the rulers recalibrate rather than jump. */
  private upm = 0;
  private quadrants: Quadrant[] = [];
  private overlay!: GroundOverlay;
  private texts: TextPanel[] = [];
  private detector = new Detector();
  private neon = new NeonPass();
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x202020, 0.3);
  private pointLights: THREE.PointLight[] = [];
  private floorUniforms: FloorUniforms = {
    uFloor: { value: new THREE.Color() },
    uLine: { value: new THREE.Color() },
    uCell: { value: 0.891 },
    uLineWidth: { value: 1.1 },
    uFloorGlow: { value: 0.9 },
  };
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2(9, 9);
  private hoverProduct = false;
  /** Ground under the pointer when it is free ground (not text or product). */
  private groundPoint: THREE.Vector3 | null = null;
  /** Ground under the pointer, whatever is in front of it. */
  private pointerGround: THREE.Vector3 | null = null;
  private pointerPx: { x: number; y: number; touch: boolean } | null = null;
  private pin: THREE.Vector3 | null = null;
  private pinAlpha = 0;
  private hud: Hud;
  private dragging = false;
  private drift = 1;
  private showcase = false;
  private showcaseWeight = 0;
  /** 0..1: the terrain tiles folding away so the product stands alone on the grid. */
  private isolate = 0;
  /** 0..1 progress of the dimension lines drawing on. */
  private dimsT = 0;
  private grab: { x: number; t: number; moved: number } | null = null;
  private hoverText: TextPanel | null = null;
  private press: { x: number; y: number } | null = null;
  private frameId = 0;
  private last = performance.now();
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private introTime = -1;
  private travel = 0;
  private pulseTime = -1;
  private pulseWait = 2.2;
  private prevPulse = -1;
  private deal: Deal | null = null;
  private dealing = false;
  private closing: { time: number; next: Deal; ready: boolean } | null = null;
  private regrowTime = -1;
  private shownFor = 0;
  private mode: Mode = "dark";
  private modeBlend = 1;
  private fromPalette: Palette = PALETTES.dark;
  private neonMix = 0;
  private time = 0;
  private productTag = 0;

  constructor(
    private container: HTMLElement,
    private events: WorldEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 1);
    container.appendChild(this.renderer.domElement);
    this.hud = new Hud(container);
    this.assets = new AssetCache(Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8));
    this.rig = new CameraRig(this.renderer.domElement, {
      projection: "orthographic",
      fov: 15.5,
      azimuth: -45,
      elevation: 22.5,
      rotation: 0,
      distance: 15.2,
      target: [0, 0.35, 0],
    }, {
      enabled: true,
      azimuth: 4,
      elevation: 2,
      pan: 0.1,
      damping: 4,
      drag: true,
      dragSpeed: 0.25,
      focusHold: 2.5,
      focusFill: 0.6,
      focusSpeed: 9,
    });
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -9;
    sc.right = sc.top = 9;
    sc.near = 1;
    sc.far = 60;
    this.sun.shadow.radius = 3;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.overlayScene.add(this.detector.group);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    const canvas = this.renderer.domElement;
    window.addEventListener("pointermove", this.onPointer);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("pointerdown", this.onPress);
    canvas.addEventListener("pointerup", this.onRelease);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("dblclick", this.onDoubleClick);
    window.addEventListener("pointerup", this.onWindowUp);
    this.resize();
    this.init().catch((e: unknown) => this.events.onError(e instanceof Error ? e : new Error(String(e))));
  }

  private async init() {
    this.config = await loadSceneConfig();
    const cfg = this.config;
    this.rig.dispose();
    this.rig = new CameraRig(this.renderer.domElement, cfg.camera, cfg.tilt);
    // A press on the product turns the product; anywhere else it orbits the view.
    this.rig.dragFilter = () => {
      this.pick();
      return !this.hoverProduct;
    };
    // A second finger turns a product turn into a pinch.
    this.rig.onGesture = () => {
      if (!this.grab) return;
      this.product.release();
      this.grab = null;
      this.press = null;
      this.container.dataset.grabbing = "false";
    };
    this.resize();
    this.floorUniforms.uCell.value = cfg.section.spacing * cfg.section.floorScale;
    this.overlay = new GroundOverlay(cfg.grid, cfg.lidar);
    this.overlay.uniforms.uCell.value = cfg.section.spacing * cfg.section.floorScale;
    this.overlay.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.scene.add(this.overlay.mesh);
    this.current = this.requestedProduct();
    this.products = cfg.products.map((p) => new Product(p, cfg.dog.light));
    for (const p of this.products) this.scene.add(p.group);
    for (let i = 0; i < 4; i++) {
      const q = new Quadrant(i, cfg, this.assets, this.floorUniforms);
      if (q.isGrid) q.buildGrid();
      this.quadrants.push(q);
      this.scene.add(q.root);
    }
    for (const t of cfg.texts) {
      const panel = new TextPanel(t);
      this.texts.push(panel);
      this.overlayScene.add(panel.mesh);
    }
    this.applyPalette(PALETTES.dark);

    // Loading: fonts, environment, product and the opening terrain deal.
    this.deal = this.requestedDeal() ?? dealTerrain(cfg, null);
    const left = cfg.sets[this.deal.left].left;
    const right = cfg.sets[this.deal.right].right;
    const total = 2 + 2 * this.products.length + Quadrant.countAssets(left) + Quadrant.countAssets(right);
    let done = 0;
    const productParts = this.products.map(() => 0);
    const report = () => this.events.onProgress(Math.min(1, (done + productParts.reduce((a, b) => a + b, 0)) / total));
    const tick = () => {
      done++;
      report();
    };
    await Promise.all([
      this.loadFonts().then(tick),
      this.loadEnvironment().then(tick),
      ...this.products.map((p, i) =>
        p
          .load(this.assets.gltf, (r) => {
            productParts[i] = r * 2;
            report();
          })
          .then(() => {
            productParts[i] = 2;
            report();
          }),
      ),
      this.quadrants[1].load(this.deal.left, left, tick),
      this.quadrants[3].load(this.deal.right, right, tick),
    ]);
    if (this.disposed) return;
    for (const t of this.texts) t.draw();
    this.applyEnvironment();
    this.product.setPresent(true, true);
    this.upm = this.product.unitsPerMetre;
    this.applyPalette(this.currentPalette());
    this.events.onLabel(dealLabel(cfg, this.deal));
    this.events.onProgress(1);
    this.events.onReady();
    this.emitShowcase();
    // Let the loader fade before the world opens.
    window.setTimeout(() => {
      this.introTime = 0;
    }, 100);
    this.last = performance.now();
    this.frameId = requestAnimationFrame(this.loop);
  }

  /** `?terrain=zen,tokyo` pins the opening deal (left set, right set), handy for comparisons. */
  private get product(): Product {
    return this.products[this.current];
  }

  /** ?p=slug picks the opening product. */
  private requestedProduct(): number {
    const slug = new URLSearchParams(window.location.search).get("p");
    return Math.max(0, this.config.products.findIndex((p) => p.slug === slug));
  }

  /**
   * Steps to another product: the current one is scanned away from the top down while the next
   * builds up from the floor, the rulers recalibrate to its scale and a lidar sweep passes.
   * In the inspection view the camera reframes onto the new piece and keeps the spec sheet open.
   */
  selectProduct(index: number) {
    const n = this.products.length;
    if (!n || this.introTime < 0) return;
    const next = ((index % n) + n) % n;
    if (next === this.current || !this.products[next].loaded) return;
    this.product.setPresent(false);
    this.product.release();
    this.grab = null;
    this.current = next;
    this.product.setPresent(true);
    this.pin = null;
    this.dimsT = 0;
    this.pulseTime = 0;
    this.prevPulse = 0;
    if (this.showcase) this.frameShowcase();
    else this.rig.resetZoom();
    const url = new URL(window.location.href);
    url.searchParams.set("p", this.product.config.slug);
    window.history.replaceState(null, "", url);
    this.emitShowcase();
  }

  private requestedDeal(): Deal | null {
    const raw = new URLSearchParams(window.location.search).get("terrain");
    const [left, right] = raw?.split(",") ?? [];
    return left && right && this.config.sets[left] && this.config.sets[right] ? { left, right } : null;
  }

  private async loadFonts() {
    // next/font serves Red Hat Mono; canvas text needs the faces loaded before it draws.
    const family = textFamily();
    await Promise.all(
      ["400", "600"].map((w) => document.fonts.load(`${w} 64px ${family}`).catch(() => undefined)),
    );
  }

  private async loadEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const hdr = await new HDRLoader().loadAsync(asset("/toon-poster-assets-studio-small-09-1k.hdr"));
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    this.scene.environment = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
  }

  private environment(): EnvironmentConfig {
    return this.config.sets[this.deal!.left].environment;
  }

  private applyEnvironment() {
    const env = this.environment();
    const sun = this.sun;
    const az = env.sunAzimuth * DEG;
    const el = env.sunElevation * DEG;
    sun.position.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(20);
    sun.color.set(env.sunColor);
    sun.intensity = env.sunIntensity;
    sun.shadow.intensity = env.shadowOpacity;
    this.hemi.color.set(env.skyColor);
    this.hemi.groundColor.set(env.groundColor);
    this.hemi.intensity = env.ambient * 2.2;
    this.scene.environmentIntensity = env.hdriIntensity;
    this.scene.environmentRotation.set(0, env.hdriRotation * DEG, 0);
    this.renderer.toneMappingExposure = env.exposure;
    for (const l of this.pointLights) this.scene.remove(l);
    this.pointLights = [];
    const sets = this.config.sets;
    const owners: [number, string][] = [
      [1, this.deal!.left],
      [3, this.deal!.right],
    ];
    for (const [index, id] of owners) {
      const [sx, sz] = QUADRANT_SIGNS[index];
      for (const l of sets[id].lights) {
        if (Math.sign(l.position[0]) !== sx || Math.sign(l.position[2]) !== sz) continue;
        const light = new THREE.PointLight(l.color, l.intensity, l.distance, 2);
        light.position.set(...l.position);
        this.scene.add(light);
        this.pointLights.push(light);
      }
    }
  }

  private applyPalette(p: Palette) {
    this.floorUniforms.uFloor.value.copy(p.floor);
    this.floorUniforms.uLine.value.copy(p.line);
    this.floorUniforms.uFloorGlow.value = p.glow;
    this.overlay.uniforms.uColor.value.copy(p.axes).multiplyScalar(p === PALETTES.light ? 1 : Math.min(this.config.grid.emission, 3));
    for (const t of this.texts) t.setColor(p.text);
    this.overlay.uniforms.uRulerColor.value.copy(p.text);
    for (const product of this.products) product.setDimensionColor(p.text);
    this.renderer.setClearColor(p.clear, 1);
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.fromPalette = this.currentPalette();
    this.mode = mode;
    this.modeBlend = 0;
    const neon = mode === "neon";
    for (const t of this.texts) t.draw(neon);
    this.detector.setNeon(neon ? new THREE.Color("#5cff95") : null);
  }

  private currentPalette(): Palette {
    const to = PALETTES[this.mode];
    const from = this.fromPalette;
    const k = easeInOut(this.modeBlend);
    return {
      floor: from.floor.clone().lerp(to.floor, k),
      line: from.line.clone().lerp(to.line, k),
      glow: THREE.MathUtils.lerp(from.glow, to.glow, k),
      axes: from.axes.clone().lerp(to.axes, k),
      text: from.text.clone().lerp(to.text, k),
      clear: from.clear.clone().lerp(to.clear, k),
    };
  }

  /** Deals a new left/right terrain pairing; the old tiles fold away before the new ones grow. */
  dealNext() {
    if (!this.config || this.dealing || this.introTime < 0) return;
    this.dealing = true;
    this.shownFor = 0;
    const next = dealTerrain(this.config, this.deal);
    const closing = { time: 0, next, ready: false };
    this.closing = closing;
    const preload = async () => {
      const cfg = this.config;
      const left = cfg.sets[next.left].left;
      const right = cfg.sets[next.right].right;
      const models = [...left.props, ...right.props].map((p) => p.model).concat([...left.scatter, ...right.scatter].map((s) => s.model));
      await Promise.all([
        this.assets.ground(left.ground.source),
        this.assets.ground(right.ground.source),
        ...models.map((m) => this.assets.template(m).catch(() => null)),
      ]);
      closing.ready = true;
    };
    preload().catch(() => {
      closing.ready = true;
    });
  }

  private async swapDeal(next: Deal) {
    const cfg = this.config;
    this.deal = next;
    await Promise.all([
      this.quadrants[1].load(next.left, cfg.sets[next.left].left, () => undefined),
      this.quadrants[3].load(next.right, cfg.sets[next.right].right, () => undefined),
    ]);
    if (this.disposed) return;
    this.applyEnvironment();
    this.events.onLabel(dealLabel(cfg, next));
    this.closing = null;
    this.regrowTime = 0;
    this.dealing = false;
  }

  private onPointer = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.rig.setPointer(x, y);
    const inside = Math.abs(x) <= 1 && Math.abs(y) <= 1;
    this.ndc.set(inside ? x : 9, inside ? y : 9);
    this.pointerPx = inside ? { x: e.clientX - rect.left, y: e.clientY - rect.top, touch: e.pointerType !== "mouse" } : null;
    const p = this.press;
    this.dragging = !!p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5;
    const g = this.grab;
    if (g) {
      const now = performance.now();
      const dx = e.clientX - g.x;
      g.moved += Math.abs(dx);
      g.x = e.clientX;
      this.product.turn(dx * 0.011, (now - g.t) / 1000);
      g.t = now;
    }
  };

  private onLeave = () => {
    this.ndc.set(9, 9);
    this.pointerPx = null;
  };

  private onPress = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.press = { x: e.clientX, y: e.clientY };
    this.pick();
    if (this.hoverProduct) {
      this.grab = { x: e.clientX, t: performance.now(), moved: 0 };
      this.product.grab();
      this.container.dataset.grabbing = "true";
    }
  };

  /** Ends a turn even when the button comes up outside the canvas. */
  private onWindowUp = () => {
    if (!this.grab) return;
    this.product.release();
    this.container.dataset.grabbing = "false";
    // Keep `grab` until the canvas release has seen it, so a turn is not read as a click.
    window.setTimeout(() => {
      this.grab = null;
    }, 0);
  };

  private onRelease = (e: PointerEvent) => {
    const p = this.press;
    this.press = null;
    this.dragging = false;
    const turned = !!this.grab && this.grab.moved > 4;
    if (!p || e.button !== 0 || turned || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) return;
    this.pick();
    if (this.showcase) {
      if (this.hoverProduct) return this.setFinish((this.product.finish + 1) % Math.max(this.product.config.finishes.length, 1));
      return this.closeShowcase();
    }
    if (this.hoverText) {
      if (this.rig.focusKey === this.hoverText.cfg.id) return this.rig.releaseFocus();
      const { centre, normal } = this.hoverText.frame();
      const t = this.config.tilt;
      this.rig.focusOn(this.hoverText.cfg.id, centre, normal, this.hoverText.width, this.hoverText.height, t.focusHold, t.focusFill);
      return;
    }
    if (this.rig.focusKey) return this.rig.releaseFocus();
    if (this.hoverProduct) return this.openShowcase();
    const g = this.groundPoint;
    if (!g) return;
    // Clicking the pin again lifts it; anywhere else moves it.
    if (this.pin && this.pin.distanceTo(g) < 0.07) {
      this.pin = null;
      return;
    }
    this.pin = g.clone();
  };

  /**
   * Inspection view, in the site's own terms: the camera keeps its isometric angle and closes in,
   * the terrain tiles fold away so the product stands alone on the grid, a lidar sweep passes,
   * and dimension lines draw on beside the spec sheet.
   */
  openShowcase() {
    if (!this.product?.loaded || this.showcase || this.introTime < 0) return;
    this.showcase = true;
    this.frameShowcase();
    if (this.pulseTime < 0) {
      this.pulseTime = 0;
      this.prevPulse = 0;
    }
    this.hud.setShowcase(true);
    this.emitShowcase();
  }

  /** Isometric close-up on the current product, leaving room for the spec sheet. */
  private frameShowcase() {
    const narrow = this.rig.aspect < 0.9;
    const cam = this.config.camera;
    const az = cam.azimuth * DEG;
    const el = cam.elevation * DEG;
    const normal = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const r = this.product.sweptRadius;
    this.rig.focusOn("product", this.product.centre, normal, r * 2.3, r * 1.5, Infinity, narrow ? 0.5 : 0.52, {
      speed: 5.5,
      returnSpeed: 4,
      offset: narrow ? [0, 0.4] : [0.34, 0],
    });
  }

  closeShowcase() {
    if (!this.showcase) return;
    this.showcase = false;
    if (this.rig.focusKey === "product") this.rig.releaseFocus();
    this.hud.setShowcase(false);
    this.emitShowcase();
  }

  setFinish(index: number) {
    if (!this.product?.loaded) return;
    this.product.setFinish(index);
    this.emitShowcase();
  }

  private emitShowcase() {
    this.events.onShowcase({
      open: this.showcase,
      finish: this.product.finish,
      index: this.current,
      products: this.config.products,
    });
  }

  /** Double-click anywhere but the product returns to the composed framing. */
  private onDoubleClick = () => {
    this.pick();
    if (!this.hoverProduct) this.rig.resetZoom();
  };

  /** Scroll zooms toward the cursor; a trackpad pinch arrives as ctrl+wheel and zooms faster. */
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.introTime < 0) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1;
    const d = THREE.MathUtils.clamp(e.deltaY * unit, -240, 240);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.rig.zoomAt(Math.exp(-d * (e.ctrlKey ? 0.012 : 0.0022)), x, y);
  };

  private pick() {
    this.hoverText = null;
    this.hoverProduct = false;
    this.groundPoint = null;
    this.pointerGround = null;
    if (this.ndc.x > 1) return;
    this.raycaster.setFromCamera(this.ndc, this.rig.camera);
    this.pointerGround = this.raycaster.ray.intersectPlane(GROUND, new THREE.Vector3());
    const hits = this.raycaster.intersectObjects(this.texts.map((t) => t.mesh), false);
    for (const h of hits) {
      const panel = h.object.userData.text as TextPanel;
      const a = h.uv ? this.textAlphaAt(panel, h.uv) : 0;
      if (a > 0) {
        this.hoverText = panel;
        return;
      }
    }
    if (this.product.hit(this.raycaster.ray)) {
      this.hoverProduct = true;
      return;
    }
    const g = this.pointerGround;
    if (g && g.length() < Math.min(this.overlay.uniforms.uReveal.value, RULER_REACH)) this.groundPoint = g;
  }

  /** Text hits only count on the drawn copy, not the transparent padding. */
  private textAlphaAt(panel: TextPanel, uv: THREE.Vector2) {
    return uv.x > 0.02 && uv.x < 0.98 && uv.y > 0.05 && uv.y < 0.95 && panel.mesh.material.uniforms.uOpacity.value > 0.5 ? 1 : 0;
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.rig.setAspect(w / h);
    const pr = this.renderer.getPixelRatio();
    this.neon.setSize(Math.round(w * pr), Math.round(h * pr));
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    try {
      this.frame(dt);
    } catch (e) {
      this.dispose();
      this.events.onError(e instanceof Error ? e : new Error(String(e)));
    }
  };

  private frame(dt: number) {
    const cfg = this.config;
    this.time += dt;
    if (this.introTime >= 0) this.introTime += dt;
    const intro = cfg.intro;
    const it = this.introTime;

    // Mode blend.
    if (this.modeBlend < 1) {
      this.modeBlend = Math.min(1, this.modeBlend + dt / 0.6);
      this.applyPalette(this.currentPalette());
    }
    const neonGoal = this.mode === "neon" ? 1 : 0;
    this.neonMix += (neonGoal - this.neonMix) * (1 - Math.exp(-dt * 10));
    this.overlay.uniforms.uCells.value = this.mode === "neon" ? 1 : 0;
    if (Math.abs(this.neonMix - neonGoal) < 0.002) this.neonMix = neonGoal;
    const neon = this.mode === "neon" ? new THREE.Color("#22ff70").multiplyScalar(0.25) : null;
    for (const p of this.products) p.setNeon(neon);

    // Intro reveal radii.
    const gridR = it < 0 ? 0 : easeInOut(it / intro.gridDuration) * MAX_RADIUS;
    const gridReveal = it >= intro.gridDuration ? FULL_REVEAL : gridR;
    let quadR = it < 0 ? 0 : easeInOut((it - intro.quadStart) / intro.quadDuration) * MAX_RADIUS;
    if (it >= intro.quadStart + intro.quadDuration) quadR = FULL_REVEAL;
    if (this.closing) {
      this.closing.time += dt;
      const p = this.closing.time / intro.quadOut;
      quadR = (1 - easeInOut(p)) * MAX_RADIUS;
      if (p >= 1 && this.closing.ready && this.dealing && this.regrowTime < 0) {
        const next = this.closing.next;
        this.regrowTime = -2;
        void this.swapDeal(next);
      }
      if (p >= 1) quadR = 0;
    } else if (this.regrowTime >= 0) {
      this.regrowTime += dt;
      const p = this.regrowTime / intro.regrowDuration;
      quadR = p >= 1 ? FULL_REVEAL : easeInOut(p) * MAX_RADIUS;
      if (p >= 1) this.regrowTime = -1;
    }
    this.quadrants[0].setReveal(gridReveal);
    this.quadrants[2].setReveal(gridReveal);
    this.isolate += ((this.showcase ? 1 : 0) - this.isolate) * (1 - Math.exp(-dt * 2.4));
    if (this.isolate < 0.002) this.isolate = 0;
    if (this.isolate > 0) quadR = Math.min(quadR, (1 - easeInOut(this.isolate)) * MAX_RADIUS);
    this.quadrants[1].setReveal(quadR);
    this.quadrants[3].setReveal(quadR);
    this.overlay.uniforms.uReveal.value = gridReveal;

    // Product and drift.
    const productT = (it - intro.dogDelay) / intro.dogDuration;
    for (const p of this.products) p.reveal = easeOutQuad(productT);
    // A drag that breaks the close-up closes it too.
    if (this.showcase && this.rig.focusKey !== "product") this.closeShowcase();
    const focused = !!this.rig.focusKey;
    const moving = focused ? 0 : 1;
    const ease = 1 - Math.exp(-dt * 2.6);
    // Terrain drifts more slowly while the visitor is zoomed in, so it stays put to look at.
    const goal = moving * (this.rig.zoomed ? 0.25 : 1);
    this.drift += (goal - this.drift) * ease;
    const drawDims = this.showcase && this.rig.focusWeight > 0.45;
    this.dimsT = THREE.MathUtils.clamp(this.dimsT + (drawDims ? dt / 1.1 : -dt / 0.3), 0, 1);
    for (const p of this.products) {
      p.dimensions = p === this.product ? easeInOut(this.dimsT) : 0;
      p.update(dt);
    }
    const settled = it >= intro.dogDelay + intro.dogDuration;
    if (settled) this.travel += this.product.config.drift * this.drift * dt;
    this.quadrants[1].setTravel(this.travel, quadR);
    this.quadrants[3].setTravel(this.travel, quadR);

    // Lidar pulse and detections.
    this.updatePulse(dt, quadR >= FULL_REVEAL);
    this.pick();
    this.events.onCursor(this.hoverText ? "text" : this.hoverProduct ? "product" : this.groundPoint ? "ground" : "none");
    this.updateInstruments(dt);
    this.detector.update(this.detections());

    // Auto deal.
    const held = focused || !!this.closing || this.regrowTime >= 0 || it < intro.quadStart + intro.quadDuration;
    if (!held) {
      this.shownFor += dt;
      if (this.shownFor >= cfg.layout.autoDeal) this.dealNext();
    }
    this.events.onDealRing(held ? "held" : "on", Math.min(this.shownFor / cfg.layout.autoDeal, 1));

    // Copy.
    const narrow = this.rig.narrowWeight;
    const focus = this.rig.focusKey;
    for (const t of this.texts) t.update(it - intro.textStart, narrow, !!focus && focus !== t.cfg.id, dt);

    this.rig.update(dt);
    this.render();
  }

  private updatePulse(dt: number, allowed: boolean) {
    const l = this.config.lidar;
    const u = this.overlay.uniforms;
    const duration = l.range / l.speed;
    if (this.pulseTime < 0) {
      if (allowed) this.pulseWait -= dt;
      if (this.pulseWait <= 0) {
        this.pulseTime = 0;
        this.prevPulse = 0;
      }
      u.uPulseAlpha.value = 0;
      return;
    }
    this.pulseTime += dt;
    const p = Math.min(this.pulseTime / duration, 1);
    const r = l.range * (1 - Math.pow(1 - p, l.power));
    u.uPulse.value = r;
    u.uPulseAlpha.value = (1 - THREE.MathUtils.smoothstep(p, 0.6, 1)) * 0.9;
    for (const q of [this.quadrants[1], this.quadrants[3]]) {
      for (const inst of q.instances) {
        if (!inst.holder.visible) continue;
        const d = Math.hypot(inst.holder.position.x, inst.holder.position.z);
        if (inst.scatter || inst.size < 0.45) continue;
        if (d > this.prevPulse && d <= r) inst.detectedAt = this.time;
      }
    }
    this.prevPulse = r;
    if (p >= 1) {
      this.pulseTime = -1;
      this.pulseWait = l.interval - duration;
    }
  }

  private detections(): Detection[] {
    let out: Detection[] = [];
    const env = (age: number) =>
      age < 0 ? 0 : Math.min(age / 0.15, 1) * (1 - THREE.MathUtils.smoothstep(age, 2.1, 2.6));
    for (const q of [this.quadrants[1], this.quadrants[3]]) {
      for (const inst of q.instances) {
        const a = env(this.time - inst.detectedAt);
        if (a <= 0 || !inst.holder.visible) continue;
        const box = this.clippedBox(inst.holder, q.sign);
        if (!box) continue;
        out.push({ key: inst.holder.uuid, box, label: inst.label, score: inst.confidence, alpha: a });
      }
    }
    // Keep the newest few tags so the scan reads as a sweep, not a cloud.
    out = out.sort((a, b) => b.alpha - a.alpha).slice(0, 3);
    this.productTag += ((this.hoverProduct && !this.showcase ? 1 : 0) - this.productTag) * 0.25;
    if (this.productTag > 0.01) {
      out.push({
        key: "product",
        box: this.product.localBounds.clone(),
        matrix: this.product.boundsMatrix.clone(),
        tagAt: this.leftmostTopCorner(),
        label: this.product.label,
        score: 1,
        alpha: this.productTag,
      });
    }
    return out;
  }

  /** The product box's top corner furthest left on screen, where the tag reads best. */
  private leftmostTopCorner(): THREE.Vector3 {
    const b = this.product.localBounds;
    const m = this.product.boundsMatrix;
    let best = new THREE.Vector3();
    let bestX = Infinity;
    for (const x of [b.min.x, b.max.x]) {
      for (const z of [b.min.z, b.max.z]) {
        const w = new THREE.Vector3(x, b.max.y, z).applyMatrix4(m);
        const sx = w.clone().project(this.rig.camera).x;
        if (sx < bestX) {
          bestX = sx;
          best = w;
        }
      }
    }
    return best;
  }

  private toScreen(at: THREE.Vector3): { x: number; y: number } {
    const v = at.clone().project(this.rig.camera);
    return { x: ((v.x + 1) / 2) * this.container.clientWidth, y: ((1 - v.y) / 2) * this.container.clientHeight };
  }

  /** Reticle, rulers, pinned reading and the showcase frame, all drawn by the HUD. */
  private updateInstruments(dt: number) {
    const u = this.overlay.uniforms;
    const hud = this.hud;
    this.upm += (this.product.unitsPerMetre - this.upm) * (1 - Math.exp(-dt * 5));
    const upm = this.upm;
    const toCm = (v: number) => (v / upm) * 100;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const k = 1 - Math.exp(-dt * 14);

    // Pointer reticle with plan coordinates (x along X, y along Z) in centimetres.
    const ptr = this.pointerPx;
    if (ptr && !ptr.touch && !this.dragging) {
      const g = this.pointerGround;
      const state = this.hoverText ? "text" : this.hoverProduct ? "product" : "ground";
      const hint = state === "product" ? (this.showcase ? "DRAG TO TURN \u00b7 CLICK FOR FINISH" : "DRAG TO TURN \u00b7 CLICK TO INSPECT") : undefined;
      hud.reticle(ptr.x, ptr.y, g ? [toCm(g.x), toCm(g.z)] : null, state, hint);
    } else {
      hud.reticle(0, 0, null, null);
    }
    this.container.dataset.reticle = String(!!ptr && !ptr.touch && !this.dragging);

    // Rulers: always on, growing out with the grid and quieter behind the close-up.
    this.showcaseWeight += ((this.showcase ? this.rig.focusWeight : 0) - this.showcaseWeight) * (1 - Math.exp(-dt * 8));
    const it = this.introTime;
    const grow = it < 0 ? 0 : easeInOut((it - this.config.intro.quadStart) / 1.8);
    const extent = RULER_REACH * grow;
    const rulerAlpha = 1 - 0.65 * this.showcaseWeight;
    u.uUnit.value = upm;
    u.uRuler.value = rulerAlpha;
    u.uRulerExtent.value = extent;
    hud.beginTicks();
    const side = 0.14;
    const maxM = Math.floor(RULER_REACH / upm);
    for (const axis of ["x", "z"] as const) {
      for (let m = -maxM; m <= maxM; m++) {
        if (m === 0) continue;
        const d = m * upm;
        const fade = 1 - THREE.MathUtils.smoothstep(Math.abs(d), extent * 0.7, extent);
        const alpha = rulerAlpha * fade;
        if (alpha < 0.01) continue;
        const s = this.toScreen(axis === "x" ? new THREE.Vector3(d, 0, side) : new THREE.Vector3(side, 0, d));
        if (s.x < -30 || s.x > w + 30 || s.y < -30 || s.y > h + 30) continue;
        hud.tick(`${axis}${m}`, s.x, s.y, `${Math.abs(m)} m`, alpha);
      }
    }
    hud.endTicks();

    // Pinned reading: accent marks on both rulers.
    this.pinAlpha += ((this.pin && !this.showcase ? 1 : 0) - this.pinAlpha) * k;
    if (this.pin) u.uPin.value.set(this.pin.x, this.pin.z);
    u.uPinAlpha.value = this.pinAlpha;
    const pin = new THREE.Vector3(u.uPin.value.x, 0, u.uPin.value.y);
    const ax = this.toScreen(new THREE.Vector3(pin.x, 0, -side * 1.3));
    const az = this.toScreen(new THREE.Vector3(-side * 1.3, 0, pin.z));
    hud.read(0, ax.x, ax.y, `x ${padCoord(toCm(pin.x))}`, this.pinAlpha);
    hud.read(1, az.x, az.y, `y ${padCoord(toCm(pin.z))}`, this.pinAlpha);

    // Showcase frame: brackets on the swept volume, the name above, the size below.
    const sw = this.showcaseWeight;
    let rect: ScreenRect | null = null;
    if (sw > 0.01) {
      rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      for (const c of this.product.frameCorners()) {
        const s = this.toScreen(c);
        rect.x0 = Math.min(rect.x0, s.x);
        rect.y0 = Math.min(rect.y0, s.y);
        rect.x1 = Math.max(rect.x1, s.x);
        rect.y1 = Math.max(rect.y1, s.y);
      }
    }
    const [L, W, H] = this.product.config.dimensions;
    hud.frame(rect, this.product.label, `${L} \u00d7 ${W} \u00d7 ${H}`, sw);
    const spots =
      sw > 0.01
        ? this.product.config.hotspots.map((hs) => ({ ...this.toScreen(this.product.hotspotWorld(hs.position)), label: hs.label }))
        : [];
    hud.spots(spots, w, h, THREE.MathUtils.smoothstep(sw, 0.55, 1));

    // Dimension figures in centimetres, once their lines have drawn on.
    const anchors = this.product.dimensionAnchors();
    const dimAlpha = THREE.MathUtils.smoothstep(this.dimsT, 0.7, 1);
    hud.dims(
      anchors && dimAlpha > 0.01
        ? [
            { ...this.toScreen(anchors.length), text: `${L}` },
            { ...this.toScreen(anchors.width), text: `${W}` },
            { ...this.toScreen(anchors.height), text: `${H}` },
          ]
        : [],
      dimAlpha,
    );
  }

  /** World box of a prop, trimmed to its quadrant so cut props get a cut box. */
  private clippedBox(obj: THREE.Object3D, sign: [number, number]): THREE.Box3 | null {
    const box = new THREE.Box3().setFromObject(obj, false);
    if (box.isEmpty()) return null;
    const [sx, sz] = sign;
    if (sx > 0) box.min.x = Math.max(box.min.x, 0);
    else box.max.x = Math.min(box.max.x, 0);
    if (sz > 0) box.min.z = Math.max(box.min.z, 0);
    else box.max.z = Math.min(box.max.z, 0);
    if (box.min.x >= box.max.x || box.min.z >= box.max.z) return null;
    return box;
  }

  private render() {
    const r = this.renderer;
    const cam = this.rig.camera;
    r.setRenderTarget(null);
    r.clear();
    if (this.neonMix > 0.001) {
      this.neon.uniforms.uMix.value = this.neonMix;
      this.neon.render(r, this.scene, cam, this.time);
    } else {
      r.render(this.scene, cam);
    }
    r.clearDepth();
    r.render(this.overlayScene, cam);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    window.removeEventListener("pointermove", this.onPointer);
    canvas.removeEventListener("pointerleave", this.onLeave);
    canvas.removeEventListener("pointerdown", this.onPress);
    canvas.removeEventListener("pointerup", this.onRelease);
    canvas.removeEventListener("wheel", this.onWheel);
    canvas.removeEventListener("dblclick", this.onDoubleClick);
    this.rig.dispose();
    window.removeEventListener("pointerup", this.onWindowUp);
    this.hud.dispose();
    for (const q of this.quadrants) q.dispose();
    for (const t of this.texts) t.dispose();
    this.neon.dispose();
    this.renderer.dispose();
    canvas.remove();
  }
}
