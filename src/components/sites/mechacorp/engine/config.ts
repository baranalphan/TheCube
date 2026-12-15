export const ASSET_ROOT = "/sites/mechacorp";

export function asset(path: string): string {
  return `${ASSET_ROOT}${path}`;
}

export type Vec3 = [number, number, number];

export interface CameraConfig {
  projection: string;
  fov: number;
  azimuth: number;
  elevation: number;
  rotation: number;
  distance: number;
  target: Vec3;
}

export interface TiltConfig {
  enabled: boolean;
  azimuth: number;
  elevation: number;
  pan: number;
  damping: number;
  drag: boolean;
  dragSpeed: number;
  focusHold: number;
  focusFill: number;
  focusSpeed: number;
}

export interface GridConfig {
  color: string;
  opacity: number;
  fade: number;
  emission: number;
  width: number;
  marker: { visible: boolean; length: number; width: number; color: string; emission: number };
}

export interface SectionConfig {
  spacing: number;
  floorScale: number;
}

export interface DogLight {
  key: number;
  keyColor: string;
  keyAzimuth: number;
  keyElevation: number;
  rim: number;
  rimColor: string;
}

export interface DogConfig {
  speed: number;
  groundSpeed: number;
  heading: number;
  scale: number;
  look: string;
  roughness: number;
  metalness: number;
  light: DogLight;
}

export interface ProductFinish {
  name: string;
  /** Material name (lower case) → colour. Materials without an entry keep their own colour. */
  colors: Record<string, string>;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductHotspot {
  label: string;
  /** Metres, from the centre of the product's footprint on the floor. */
  position: [number, number, number];
}

export interface ProductPhoto {
  src: string;
  thumb: string;
  width: number;
  height: number;
  alt: string;
}

export interface ProductConfig {
  /** URL key (?p=slug) and file stem of the model. */
  slug: string;
  name: string;
  designer: string;
  year: string;
  description: string;
  /** Length × width × height in centimetres. */
  dimensions: [number, number, number];
  specs: ProductSpec[];
  hotspots: ProductHotspot[];
  /** GLB under the site's asset root, in metres. */
  model: string;
  /** USDZ for iOS AR Quick Look; Android Scene Viewer uses the GLB. */
  usdz: string;
  photos: ProductPhoto[];
  /** Longest horizontal side, in scene units. */
  length: number;
  /** The same side in metres, for the coordinate readout. */
  realLength: number;
  /** Yaw in degrees after the longest side is turned onto X. */
  heading: number;
  /** Terrain drift past the product, scene units per second. */
  drift: number;
  roughness: number;
  finish: number;
  finishes: ProductFinish[];
}

export interface LidarConfig {
  interval: number;
  speed: number;
  power: number;
  range: number;
  width: number;
  spacing: number;
  dotSize: number;
  color: string;
}

export interface TextIntro {
  style: "wipe" | "rise" | "fade";
  delay: number;
  duration: number;
  offset: Vec3;
}

export interface TextConfig {
  id: string;
  text: string;
  index: string;
  indexScale: number;
  size: number;
  weight: number;
  tracking: number;
  lineHeight: number;
  anchor: "top" | "bottom";
  color: string;
  position: Vec3;
  rotation: Vec3;
  intro: TextIntro;
  narrow?: { offset: Vec3; scale: number };
}

export interface IntroConfig {
  gridDuration: number;
  dogDelay: number;
  dogDuration: number;
  textStart: number;
  quadStart: number;
  quadDuration: number;
  quadOut: number;
  regrowDuration: number;
  edgeColor: string;
}

export interface LayoutConfig {
  quadrantSize: number;
  clearLane: number;
  autoDeal: number;
}

export interface EnvironmentConfig {
  hdriIntensity: number;
  hdriRotation: number;
  sunAzimuth: number;
  sunElevation: number;
  sunIntensity: number;
  sunColor: string;
  ambient: number;
  skyColor: string;
  groundColor: string;
  shadowOpacity: number;
  exposure: number;
  nightType: boolean;
}

export interface PostConfig {
  contrast: number;
  saturation: number;
  temperature: number;
  grain?: number;
}

export interface PointLightConfig {
  position: Vec3;
  color: string;
  intensity: number;
  distance: number;
}

export interface GroundConfig {
  source: string;
  tint: string;
  brightness: number;
  tiling: number;
  roughness: number;
  reflections: number;
  stripe?: { enabled: boolean; color: string; width: number; angle: number; offset: number };
}

export interface PropConfig {
  model: string;
  position: Vec3;
  rotation: number;
  size: number;
}

export interface DecalConfig {
  texture: string;
  normalMap?: string;
  position: [number, number];
  rotation: number;
  size: [number, number];
  color?: string;
  opacity?: number;
}

export interface ScatterConfig {
  model: string;
  layouts: number[][];
}

export interface QuadrantConfig {
  label: string;
  ground: GroundConfig;
  props: PropConfig[];
  decals: DecalConfig[];
  scatter: ScatterConfig[];
  period: number | null;
}

export interface SetConfig {
  environment: EnvironmentConfig;
  post: PostConfig;
  lights: PointLightConfig[];
  left: QuadrantConfig;
  right: QuadrantConfig;
}

export interface SceneConfig {
  camera: CameraConfig;
  tilt: TiltConfig;
  grid: GridConfig;
  section: SectionConfig;
  dog: DogConfig;
  products: ProductConfig[];
  lidar: LidarConfig;
  texts: TextConfig[];
  intro: IntroConfig;
  layout: LayoutConfig;
  propScale: { all: number; models: Record<string, number> };
  sets: Record<string, SetConfig>;
}

export type Mode = "dark" | "neon" | "light";

export const MODE_ORDER: Mode[] = ["dark", "neon", "light"];

export interface Deal {
  left: string;
  right: string;
}

/** Quadrant sign per index: back, left, front, right ([sx, sz]). */
export const QUADRANT_SIGNS: [number, number][] = [
  [1, -1],
  [-1, -1],
  [-1, 1],
  [1, 1],
];

/** K9 part-group colours per look, from the source's look presets. */
export const DOG_LOOKS: Record<string, Record<string, string>> = {
  graphite: {
    shell: "#2c2e33",
    belly: "#1b1c1f",
    sensor: "#0c0d0f",
    lidar: "#3d4148",
    handle: "#2f3236",
    buttons: "#c9ccd1",
    actuators: "#33363b",
    covers: "#26282c",
    "upper-legs": "#26282c",
    "lower-legs": "#3a3d43",
    feet: "#111214",
    hardware: "#5a5e65",
  },
  bone: {
    shell: "#f1eee8",
    belly: "#bdb8ae",
    sensor: "#1a1a1a",
    lidar: "#cfcac0",
    handle: "#e7e3dc",
    buttons: "#f06b16",
    actuators: "#c9c5bc",
    covers: "#d9d6cf",
    "upper-legs": "#e3dfd7",
    "lower-legs": "#f1eee8",
    feet: "#262626",
    hardware: "#9a958c",
  },
  signal: {
    shell: "#f4f4f1",
    belly: "#2a2d33",
    sensor: "#111216",
    lidar: "#ff5a1f",
    handle: "#ff5a1f",
    buttons: "#ff5a1f",
    actuators: "#2a2d33",
    covers: "#ff5a1f",
    "upper-legs": "#2a2d33",
    "lower-legs": "#f4f4f1",
    feet: "#111216",
    hardware: "#8b9099",
  },
  field: {
    shell: "#ff4d00",
    belly: "#1c1c1e",
    sensor: "#0d0d0f",
    lidar: "#1c1c1e",
    handle: "#1c1c1e",
    buttons: "#f4f4f1",
    actuators: "#2a2a2d",
    covers: "#1c1c1e",
    "upper-legs": "#ff4d00",
    "lower-legs": "#1c1c1e",
    feet: "#0f0f10",
    hardware: "#6b6f76",
  },
  ops: {
    shell: "#f7f7f5",
    belly: "#e2e3e0",
    sensor: "#0f1012",
    lidar: "#eceeee",
    handle: "#c8ccd2",
    buttons: "#4d7cff",
    actuators: "#b9bdc4",
    covers: "#4d7cff",
    "upper-legs": "#f7f7f5",
    "lower-legs": "#dedfdc",
    feet: "#2a2b2e",
    hardware: "#a0a4ab",
  },
};

export const LOOK_ORDER = ["graphite", "bone", "signal", "field", "ops"];

export async function loadSceneConfig(): Promise<SceneConfig> {
  const res = await fetch(asset("/data/scene.json"));
  if (!res.ok) throw new Error(`Scene config failed to load (${res.status})`);
  return (await res.json()) as SceneConfig;
}

/** Picks a left/right pairing from two different sets, avoiding the previous deal. */
export function dealTerrain(config: SceneConfig, previous: Deal | null, random: () => number = Math.random): Deal {
  const ids = Object.keys(config.sets);
  for (let attempt = 0; attempt < 50; attempt++) {
    const left = ids[Math.floor(random() * ids.length)];
    const right = ids[Math.floor(random() * ids.length)];
    if (left === right) continue;
    if (previous && (previous.left === left || previous.right === right)) continue;
    return { left, right };
  }
  return { left: ids[0], right: ids[1] };
}

export function dealLabel(config: SceneConfig, deal: Deal): string {
  return `${config.sets[deal.left].left.label} / ${config.sets[deal.right].right.label}`;
}
