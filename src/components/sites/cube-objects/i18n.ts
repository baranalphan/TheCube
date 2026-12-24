export const LANGS = ["en", "tr"] as const;

export type Lang = (typeof LANGS)[number];

export type Localized = Record<Lang, string>;

const en = {
  all: "All objects",
  allLabel: "Cube Objects, all objects",
  object: "Object",
  previous: "Previous",
  next: "Next",
  open3d: "View in 3D",
  close3d: "Close 3D",
  showPerson: "Show person",
  hidePerson: "Hide person",
  scale: "1 m. All objects at the same scale.",
  showPhoto: "Show the studio photo",
  dragMouse: "Drag to turn, scroll to zoom.",
  dragTouch: "Drag to turn, pinch to zoom.",
  no3d: "This browser cannot show the 3D view.",
  otherLang: "Türkçe",
  homeTitle: "Cube Objects | Steel furniture, made to order",
  homeDescription:
    "Ten pieces of furniture in brushed steel, made to order. See every piece at the same scale, cut from drawing to studio photo, and turn it in 3D at its true size.",
  notFoundTitle: "Page not found",
  notFound: "There is no page at this address.",
};

export type Dictionary = typeof en;

const tr: Dictionary = {
  all: "Tüm objeler",
  allLabel: "Cube Objects, tüm objeler",
  object: "Obje",
  previous: "Önceki",
  next: "Sonraki",
  open3d: "3D incele",
  close3d: "3D kapat",
  showPerson: "İnsan göster",
  hidePerson: "İnsanı gizle",
  scale: "1 m. Bütün objeler aynı ölçekte.",
  showPhoto: "Stüdyo fotoğrafını göster",
  dragMouse: "Döndürmek için sürükle, yakınlaşmak için kaydır.",
  dragTouch: "Döndürmek için sürükle, yakınlaşmak için iki parmağını aç.",
  no3d: "Bu tarayıcı 3D görünümü gösteremiyor.",
  otherLang: "English",
  homeTitle: "Cube Objects | Sipariş üzerine çelik mobilya",
  homeDescription:
    "Fırçalı çelikten, sipariş üzerine üretilen on mobilya. Hepsini aynı ölçekte gör, çizimden stüdyo fotoğrafına geç ve gerçek ölçüsüyle 3D döndür.",
  notFoundTitle: "Sayfa bulunamadı",
  notFound: "Bu adreste bir sayfa yok.",
};

const DICTIONARIES: Record<Lang, Dictionary> = { en, tr };

export const dictionary = (lang: Lang): Dictionary => DICTIONARIES[lang];

export const otherLang = (lang: Lang): Lang => (lang === "en" ? "tr" : "en");

const prefix = (lang: Lang) => (lang === "tr" ? "/tr" : "");

/** English lives at the root, Turkish under /tr. */
export const paths = {
  home: (lang: Lang) => prefix(lang) || "/",
  object: (lang: Lang, id: string) => `${prefix(lang)}/objects/${id}`,
};
