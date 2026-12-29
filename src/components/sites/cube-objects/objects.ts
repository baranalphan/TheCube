import records from "./data/objects.json";
import type { Lang, Localized } from "./i18n";

/**
 * One piece as the designer delivers it (scripts/cube-objects-import.mjs). Lengths are metres
 * (x right, y back, z up); "px" are pixels of the studio render. The pictures, camera and model
 * belong together, so a changed size or a new piece needs a fresh package from the designer.
 */
export interface ObjectRecord {
  id: string;
  name: string;
  kind: string;
  /** Width × depth × height in mm, as shown. */
  dim: string;
  mat: string;
  /** Bounding box, metres. */
  lo: number[];
  hi: number[];
  /** The studio camera: a 3 × 4 projection matrix, row by row. */
  m: number[];
  /** Bounds of the piece inside the render [x0, y0, x1, y1], px. */
  box: number[];
  /** Places of the clear volume, the steel and the shadow [x, y, width, height], px. */
  crop: number[];
  cut: number[];
  sh: number[];
  /** Area of the pictures on the first page [u0, u1, v0, v1, rim], metres. */
  iso: number[];
  /** Radius of the shadow, metres. */
  R: number;
  /** Studio photos: how many, width by height, what each shows, and the size of its file. */
  shots: number;
  ar: number;
  views: string[];
  sizes: number[][];
}

/** The order is the designer's: a piece on wheels follows its fixed version. */
export const OBJECTS: ObjectRecord[] = records;

const KINDS: Record<string, string> = {
  Armchair: "Koltuk",
  "Coffee table": "Sehpa",
  "Mini console": "Mini konsol",
  Nightstand: "Komodin",
  "Nightstand on wheels": "Tekerlekli komodin",
  Wardrobe: "Gardırop",
  "Wardrobe on wheels": "Tekerlekli gardırop",
  "Ping pong table": "Masa tenisi masası",
  Workstation: "Çalışma masası",
  "Square dining table": "Kare yemek masası",
};

const VIEWS: Record<string, string> = {
  "Front right": "Sağ ön",
  Side: "Yan",
  Profile: "Profil",
  "Back right": "Sağ arka",
  Detail: "Detay",
  Angle: "Çapraz",
  Front: "Ön",
  "Low angle": "Alçak açı",
  Back: "Arka",
  "Back angle": "Arka çapraz",
  "Seat edge": "Oturak kenarı",
  Corner: "Köşe",
  Recess: "Hazne",
  "From above": "Üstten",
  "Other side": "Diğer yan",
  "Top edge": "Üst kenar",
  "Sheet edge": "Levha kenarı",
  Caster: "Tekerlek",
  Centred: "Ortadan",
  "Short side": "Kısa kenar",
  "Long side": "Uzun kenar",
  Perspective: "Perspektif",
  "Open drawer": "Açık çekmece",
  Wide: "Geniş",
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
  "wardrobe-fixed": {
    en: "An open wardrobe that stands on the floor. A hanging rail runs between two perforated sides, above a row of three open compartments.",
    tr: "Yere oturan, açık bir gardırop. Askı borusu iki delikli yan levhanın arasında uzanır, altında yan yana üç açık bölme vardır.",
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
    en: "A desk with full sheets for legs. The deep front below its top is a drawer as wide as the desk.",
    tr: "Ayakları boydan boya levha olan bir çalışma masası. Tablanın altındaki derin ön yüz, masa boyunca uzanan bir çekmecedir.",
  },
  "dining-table": {
    en: "A square table. Two crossing steel planes carry a thin top that reaches past them on every side.",
    tr: "Kare bir yemek masası. Birbirini kesen iki çelik levha, her yandan dışarı taşan ince tablayı taşır.",
  },
};

/** What the designer's text sheet of a piece says beyond its short description. */
interface TextSheet {
  /** The paragraphs of the piece; they take the place of the short description. */
  text: string[];
  material: string;
  weight: string;
  production: string;
}

const TEXT_SHEETS: Record<string, Record<Lang, TextSheet>> = {
  "coffee-table": {
    en: {
      text: [
        "Caesura is a low table defined by a single intervention: a square recess, set towards one corner of an otherwise continuous surface.",
        "At 250 × 250 mm and 30 mm deep, the recess is proportioned for the objects carried through the day, such as keys and a watch. Its depth lets them sit within the volume, preserving the clean profile of the table.",
        "The base is set back beneath the body and remains out of view, so that the table appears to float just above the floor.",
      ],
      material: "Brushed 304 stainless steel",
      weight: "Approximately 28 kg",
      production: "Made to order. Ships in 2–6 weeks.",
    },
    tr: {
      text: [
        "Caesura, tek bir müdahaleyle tanımlanan alçak bir sehpadır: kesintisiz bir yüzeyin köşesine doğru yerleştirilmiş kare bir oyuk.",
        "250 × 250 mm ölçüsünde ve 30 mm derinliğindeki oyuk, anahtar ve saat gibi gün boyu taşınan eşyalar için boyutlandırılmıştır. Derinliği, bu eşyaları hacmin içine alarak sehpanın yalın profilini korur.",
        "Ayak, gövdenin altında geriye çekilmiştir ve dışarıdan görünmez. Sehpa bu sayede yerin hemen üzerinde süzülüyormuş izlenimi verir.",
      ],
      material: "Fırçalı 304 paslanmaz çelik",
      weight: "Yaklaşık 28 kg",
      production: "Siparişe özel üretilir. 2–6 hafta içinde gönderilir.",
    },
  },
};

/** Turkish lira. Placeholders until the studio sets the real prices. */
const PRICES: Record<string, number> = {
  "armchair-1": 170_000,
  "armchair-2": 190_000,
  "coffee-table": 120_000,
  "mini-console": 145_000,
  "nightstand-1": 80_000,
  "nightstand-2": 90_000,
  "wardrobe-fixed": 410_000,
  wardrobe: 430_000,
  "ping-pong-table": 725_000,
  workstation: 290_000,
  "dining-table": 320_000,
};

const translate = (words: Record<string, string>, word: string, lang: Lang) =>
  lang === "tr" ? (words[word] ?? word) : word;

export const objectKind = (o: ObjectRecord, lang: Lang) => translate(KINDS, o.kind, lang);

/** The designer's texts of a piece, for the pieces that have them. */
export const objectTexts = (o: ObjectRecord, lang: Lang): TextSheet | undefined => TEXT_SHEETS[o.id]?.[lang];

export const objectMaterial = (o: ObjectRecord, lang: Lang) =>
  objectTexts(o, lang)?.material ?? translate(MATERIALS, o.mat, lang);

export const viewName = (o: ObjectRecord, n: number, lang: Lang) => translate(VIEWS, o.views[n], lang);

/** One paragraph on the piece. */
export const objectDescription = (o: ObjectRecord, lang: Lang) =>
  objectTexts(o, lang)?.text[0] ?? DESCRIPTIONS[o.id]?.[lang] ?? "";

/** 120,000 TL in English, 120.000 TL in Turkish, as the typeface has no lira sign; "" for a piece without a price. */
export function objectPrice(o: ObjectRecord, lang: Lang): string {
  const price = PRICES[o.id];
  return price === undefined ? "" : `${new Intl.NumberFormat(lang).format(price)}\u00a0TL`;
}

export const objectSize = (o: ObjectRecord) => `${o.dim} mm`;

/** Name of a piece in addresses: LIFTÉ is lifte, NOCTELLE 4 is noctelle-4. */
export const objectSlug = (o: ObjectRecord) =>
  o.name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

export const objectBySlug = (slug: string) => OBJECTS.find((o) => objectSlug(o) === slug);

/** Position of the piece named in an address, or -1 on the page with every piece. */
export function indexFromPath(pathname: string): number {
  const slug = /\/objects\/([^/]+)/.exec(pathname)?.[1];
  return slug ? OBJECTS.findIndex((o) => objectSlug(o) === slug) : -1;
}
