import records from "./data/objects.json";
import type { Lang, Localized } from "./i18n";

/**
 * One piece as the designer delivers it. Lengths are metres (x right, y back, z up); "px" are
 * pixels of the studio render. The pictures, camera and model belong together, so a changed
 * size or a new piece needs a fresh set from the designer rather than an edit here.
 */
export interface ObjectRecord {
  id: string;
  name: string;
  /** Width × depth × height in mm, as shown. */
  dim: string;
  /** 1 puts ≈ in front of the size. */
  approx: number;
  mat: string;
  /** Bounding box, metres. */
  lo: number[];
  hi: number[];
  /** The studio camera: a 3 × 4 projection matrix, row by row. */
  m: number[];
  /** Side face turned to the camera: l or r. */
  side: string;
  /** Bounds of the piece inside the render [x0, y0, x1, y1], px. */
  box: number[];
  /** Place of the steel and light pictures [x, y, width, height], px. */
  crop: number[];
  /** Place of the photo, px, and the pixel widths of its two sizes. */
  pc: number[];
  pw: number[];
  /** Area of the picture in the line-up [u0, u1, v0, v1, margin], metres. */
  iso: number[];
}

export const OBJECTS: ObjectRecord[] = records;

const TURKISH_NAMES: Record<string, string> = {
  "armchair-1": "Koltuk 1",
  "armchair-2": "Koltuk 2",
  "coffee-table": "Sehpa",
  "mini-console": "Mini konsol",
  "nightstand-1": "Komodin 1",
  "nightstand-2": "Komodin 2",
  wardrobe: "Gardırop",
  "ping-pong-table": "Ping pong masası",
  workstation: "Çalışma masası",
  "dining-table": "Yemek masası",
};

const MATERIALS: Record<string, string> = {
  "Brushed stainless steel": "Fırçalı paslanmaz çelik",
  "Brushed stainless steel, steel castors": "Fırçalı paslanmaz çelik, çelik tekerlek",
  "Perforated brushed stainless steel": "Delikli fırçalı paslanmaz çelik",
  "Brushed aluminium, perforated net": "Fırçalı alüminyum, delikli file",
};

const DESCRIPTIONS: Record<string, Localized> = {
  "armchair-1": {
    en: "A lounge chair in one continuous folded line: reclined back, seat and base.",
    tr: "Tek bir çizgi gibi katlanan koltuk: geriye yatan sırt, oturak ve taban.",
  },
  "armchair-2": {
    en: "An upright armchair built from flat sheets. The sides run down to the floor as legs, and the wide panels on top of them are the armrests.",
    tr: "Düz levhalardan kurulan dik bir koltuk. Yan levhalar yere kadar inip ayak olur, üstlerindeki geniş levhalar kolçaktır.",
  },
  "coffee-table": {
    en: "A low steel block with a square tray recessed into one corner of its top.",
    tr: "Alçak bir çelik blok. Üst yüzünün bir köşesine kare bir hazne gömülüdür.",
  },
  "mini-console": {
    en: "A long, low console with two open compartments side by side.",
    tr: "Yan yana iki açık bölmesi olan uzun ve alçak bir konsol.",
  },
  "nightstand-1": {
    en: "A bedside table with one open compartment. Its sides and back rise above the top as a low rim.",
    tr: "Tek açık bölmeli bir komodin. Yanları ve arkası, üst yüzün çevresinde alçak bir kenar oluşturur.",
  },
  "nightstand-2": {
    en: "A steel cube on castors, open at the front.",
    tr: "Önü açık, tekerlekli bir çelik küp.",
  },
  wardrobe: {
    en: "An open wardrobe on castors. A hanging rail runs between two perforated sides, above a row of three open compartments.",
    tr: "Tekerlekli, açık bir gardırop. Askı borusu iki delikli yan levhanın arasında uzanır, altında yan yana üç açık bölme vardır.",
  },
  "ping-pong-table": {
    en: "A full-size table tennis table. Two tapering ends rise from a floor plate to carry the top, and the net is a perforated metal panel.",
    tr: "Tam ölçülü bir masa tenisi masası. Yer levhasından yükselen iki eğimli ayak tablayı taşır, file ise delikli bir metal levhadır.",
  },
  workstation: {
    en: "A desk with full sheets for legs and a deep apron under the front edge of its top.",
    tr: "Ayakları boydan boya levha olan bir çalışma masası. Tablanın ön kenarının altında derin bir alın levhası vardır.",
  },
  "dining-table": {
    en: "A square table. Two crossing steel planes carry a thin top that reaches past them on every side.",
    tr: "Kare bir yemek masası. Birbirini kesen iki çelik levha, her yandan dışarı taşan ince tablayı taşır.",
  },
};

export const objectName = (o: ObjectRecord, lang: Lang) => (lang === "tr" ? (TURKISH_NAMES[o.id] ?? o.name) : o.name);

export const objectMaterial = (o: ObjectRecord, lang: Lang) => (lang === "tr" ? (MATERIALS[o.mat] ?? o.mat) : o.mat);

export const objectDescription = (o: ObjectRecord, lang: Lang) => DESCRIPTIONS[o.id]?.[lang] ?? "";

export const objectSize = (o: ObjectRecord) => `${o.approx ? "≈ " : ""}${o.dim} mm`;

/** Position of the piece named in an address, or -1 on the page with every piece. */
export function indexFromPath(pathname: string): number {
  const id = /\/objects\/([^/]+)/.exec(pathname)?.[1];
  return id ? OBJECTS.findIndex((o) => o.id === id) : -1;
}
