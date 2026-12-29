export const LANGS = ["en", "tr"] as const;

export type Lang = (typeof LANGS)[number];

export type Localized = Record<Lang, string>;

const en = {
  all: "All objects",
  allLabel: "Cube Object, all objects",
  objects: "Objects",
  object: "Object",
  previous: "Previous",
  next: "Next",
  open3d: "View in 3D",
  close3d: "Close 3D",
  openDrawer: "Open drawer",
  closeDrawer: "Close drawer",
  made: ["304 stainless steel", "Designed in Istanbul"],
  count: "objects",
  scale: "1 square = 10 cm",
  index: "Index",
  showSteel: "Show in steel",
  photos: "Studio photos",
  openPhoto: "Open the photo",
  /** Drawn on the floor of the first page. Lines of the sentence hold 14 letters at most. */
  canvas: {
    sentence: ["Steel, reduced", "to its edges."] as [string, string],
    soon: "Coming soon",
    floor: "Floor with eleven objects. Use the arrow keys to move between objects and Enter to open one.",
  },
  dragMouse: "Drag to turn, scroll to zoom.",
  dragTouch: "Drag to turn, pinch to zoom.",
  no3d: "This browser cannot show the 3D view.",
  otherLang: "Türkçe",
  homeTitle: "Cube Object | Steel furniture, made to order",
  objectTitle: (name: string, kind: string) => `${name}, ${kind.toLocaleLowerCase("en")} | Cube Object`,
  homeDescription:
    "Eleven pieces of furniture in brushed steel and aluminium, made to order. See every piece at the same scale, watch it turn from drawing to steel, and turn it in 3D at its true size.",
  notFoundTitle: "Page not found",
  notFound: "There is no page at this address.",
  close: "Close",
  about: {
    title: "About",
    description: "Cube Object makes furniture from brushed steel and aluminium sheet, one order at a time.",
  },
  privacy: {
    title: "Privacy",
    description: "What Cube Object receives when you send a quote request, and what this site does not collect.",
  },
  details: {
    title: "Details",
    kind: "Type",
    price: "Price",
    dimensions: "Dimensions",
    material: "Material",
    materialAndFinish: "Material and finish",
    weight: "Weight",
    width: "Width",
    depth: "Depth",
    height: "Height",
    withNet: "Height with net",
    production: "Production",
    toOrder: "Made to order",
  },
  ar: {
    open: "See it in your room",
    scan: "Scan with your phone, then choose this button there to see the piece in your room at its true size.",
  },
  quote: {
    title: "Request a quote",
    intro:
      "Every piece is made to order. Tell us what you have in mind and we reply by email with a quote, lead time and delivery.",
    piece: "Object",
    general: "General question",
    name: "Name",
    email: "Email",
    phone: "Phone, optional",
    quantity: "Quantity",
    city: "City and country, for delivery",
    message: "Notes, optional",
    send: "Send request",
    sending: "Sending",
    privacy: "We use these details only to answer your request.",
    sent: "Request received.",
    reply: "We will reply by email with a quote, lead time and delivery.",
    notDelivered:
      "Development mode: the request was checked but not emailed. Set RESEND_API_KEY and QUOTE_TO_EMAIL to deliver it.",
    again: "New request",
    wrong: {
      name: "Please enter your name.",
      email: "Please enter a valid email address.",
      quantity: "Choose a quantity from 1 to 99.",
    },
    failure: {
      invalid: "Please check the marked fields.",
      busy: "Too many requests. Please try again in a few minutes.",
      unavailable: "Quote requests are not available right now. Please try again later.",
      failed: "Your request could not be sent. Please try again.",
    },
  },
};

export type Dictionary = typeof en;

const tr: Dictionary = {
  all: "Tüm objeler",
  allLabel: "Cube Object, tüm objeler",
  objects: "Objeler",
  object: "Obje",
  previous: "Önceki",
  next: "Sonraki",
  open3d: "3D incele",
  close3d: "3D kapat",
  openDrawer: "Çekmeceyi aç",
  closeDrawer: "Çekmeceyi kapat",
  made: ["304 paslanmaz çelik", "İstanbul'da tasarlandı"],
  count: "obje",
  scale: "1 kare = 10 cm",
  index: "Liste",
  showSteel: "Çelik halini göster",
  photos: "Stüdyo fotoğrafları",
  openPhoto: "Fotoğrafı aç",
  canvas: {
    sentence: ["Kenarlarına", "inen çelik."],
    soon: "Yakında",
    floor: "On bir objenin durduğu zemin. Objeler arasında ok tuşlarıyla gezin, Enter ile açın.",
  },
  dragMouse: "Döndürmek için sürükleyin, yakınlaşmak için kaydırın.",
  dragTouch: "Döndürmek için sürükleyin, yakınlaşmak için iki parmağınızı açın.",
  no3d: "Bu tarayıcı 3D görünümü gösteremiyor.",
  otherLang: "English",
  homeTitle: "Cube Object | Sipariş üzerine çelik mobilya",
  objectTitle: (name, kind) => `${name}, ${kind.toLocaleLowerCase("tr")} | Cube Object`,
  homeDescription:
    "Fırçalı çelik ve alüminyumdan, sipariş üzerine üretilen on bir mobilya. Hepsini aynı ölçekte görün, çizimden çeliğe dönüşmelerini izleyin ve gerçek ölçüleriyle 3D döndürün.",
  notFoundTitle: "Sayfa bulunamadı",
  notFound: "Bu adreste bir sayfa yok.",
  close: "Kapat",
  about: {
    title: "Hakkında",
    description: "Cube Object, fırçalı çelik ve alüminyum levhadan sipariş üzerine mobilya üretir.",
  },
  privacy: {
    title: "Gizlilik",
    description: "Teklif talebi gönderdiğinizde Cube Object'e hangi bilgiler ulaşır ve bu site neleri toplamaz.",
  },
  details: {
    title: "Detaylar",
    kind: "Tür",
    price: "Fiyat",
    dimensions: "Ölçüler",
    material: "Malzeme",
    materialAndFinish: "Malzeme ve yüzey",
    weight: "Ağırlık",
    width: "Genişlik",
    depth: "Derinlik",
    height: "Yükseklik",
    withNet: "File dahil yükseklik",
    production: "Üretim",
    toOrder: "Sipariş üzerine",
  },
  ar: {
    open: "Odanızda görün",
    scan: "Telefonunuzla okutun ve orada aynı düğmeye dokunun. Parça odanızda gerçek boyutuyla görünür.",
  },
  quote: {
    title: "Teklif iste",
    intro:
      "Her parça sipariş üzerine üretilir. Aklınızdakini yazın; teklifimizi, üretim süresini ve teslimat bilgisini e-postayla iletelim.",
    piece: "Obje",
    general: "Genel soru",
    name: "Ad soyad",
    email: "E-posta",
    phone: "Telefon, isteğe bağlı",
    quantity: "Adet",
    city: "Teslimat için şehir ve ülke",
    message: "Notlar, isteğe bağlı",
    send: "Talebi gönder",
    sending: "Gönderiliyor",
    privacy: "Bu bilgileri yalnızca talebinizi yanıtlamak için kullanırız.",
    sent: "Talebiniz bize ulaştı.",
    reply: "Teklifimizi, üretim süresini ve teslimat bilgisini e-postayla göndereceğiz.",
    notDelivered:
      "Geliştirme modu: talep kontrol edildi ama e-postayla gönderilmedi. Göndermek için RESEND_API_KEY ve QUOTE_TO_EMAIL değerlerini tanımlayın.",
    again: "Yeni talep",
    wrong: {
      name: "Lütfen adınızı yazın.",
      email: "Lütfen geçerli bir e-posta adresi yazın.",
      quantity: "1 ile 99 arasında bir adet seçin.",
    },
    failure: {
      invalid: "Lütfen işaretli alanları kontrol edin.",
      busy: "Çok fazla talep gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.",
      unavailable: "Teklif talepleri şu anda alınamıyor. Lütfen daha sonra tekrar deneyin.",
      failed: "Talebiniz gönderilemedi. Lütfen tekrar deneyin.",
    },
  },
};

const DICTIONARIES: Record<Lang, Dictionary> = { en, tr };

export const dictionary = (lang: Lang): Dictionary => DICTIONARIES[lang];

export const otherLang = (lang: Lang): Lang => (lang === "en" ? "tr" : "en");

const prefix = (lang: Lang) => (lang === "tr" ? "/tr" : "");

/** English lives at the root, Turkish under /tr. */
export const paths = {
  home: (lang: Lang) => prefix(lang) || "/",
  /** slug: see objectSlug. */
  object: (lang: Lang, slug: string) => `${prefix(lang)}/objects/${slug}`,
  about: (lang: Lang) => `${prefix(lang)}/about`,
  privacy: (lang: Lang) => `${prefix(lang)}/privacy`,
};
