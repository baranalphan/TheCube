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
  scale: "1 square = 10 cm",
  cubes: "cubes",
  index: "Index",
  showPhoto: "Show the studio photo",
  dragMouse: "Drag to turn, scroll to zoom.",
  dragTouch: "Drag to turn, pinch to zoom.",
  no3d: "This browser cannot show the 3D view.",
  otherLang: "Türkçe",
  homeTitle: "Cube Objects | Steel furniture, made to order",
  homeDescription:
    "Ten pieces of furniture in brushed steel and aluminium, made to order. See every piece at the same scale, cut from drawing to studio photo, and turn it in 3D at its true size.",
  notFoundTitle: "Page not found",
  notFound: "There is no page at this address.",
  close: "Close",
  about: {
    title: "About",
    description: "Cube Objects makes furniture from brushed steel and aluminium sheet, one order at a time.",
  },
  privacy: {
    title: "Privacy",
    description: "What Cube Objects receives when you send a quote request, and what this site does not collect.",
  },
  details: {
    title: "Details",
    material: "Material",
    width: "Width",
    depth: "Depth",
    height: "Height",
    withNet: "Height with net",
    production: "Production",
    toOrder: "Made to order",
    photos: "Photographs",
  },
  ar: {
    open: "See it in your room",
    scan: "Scan with your phone, then choose this button there to see the piece in your room at its true size.",
  },
  quote: {
    title: "Request a quote",
    intro: "Every piece is made to order. Tell us what you have in mind and we reply by email with price, lead time and delivery.",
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
    reply: "We will reply by email with price, lead time and delivery.",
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
  allLabel: "Cube Objects, tüm objeler",
  object: "Obje",
  previous: "Önceki",
  next: "Sonraki",
  open3d: "3D incele",
  close3d: "3D kapat",
  showPerson: "İnsan göster",
  hidePerson: "İnsanı gizle",
  scale: "1 kare = 10 cm",
  cubes: "küp",
  index: "Liste",
  showPhoto: "Stüdyo fotoğrafını göster",
  dragMouse: "Döndürmek için sürükleyin, yakınlaşmak için kaydırın.",
  dragTouch: "Döndürmek için sürükleyin, yakınlaşmak için iki parmağınızı açın.",
  no3d: "Bu tarayıcı 3D görünümü gösteremiyor.",
  otherLang: "English",
  homeTitle: "Cube Objects | Sipariş üzerine çelik mobilya",
  homeDescription:
    "Fırçalı çelik ve alüminyumdan, sipariş üzerine üretilen on mobilya. Hepsini aynı ölçekte görün, çizimden stüdyo fotoğrafına geçin ve gerçek ölçüsüyle 3D döndürün.",
  notFoundTitle: "Sayfa bulunamadı",
  notFound: "Bu adreste bir sayfa yok.",
  close: "Kapat",
  about: {
    title: "Hakkında",
    description: "Cube Objects, fırçalı çelik ve alüminyum levhadan sipariş üzerine mobilya üretir.",
  },
  privacy: {
    title: "Gizlilik",
    description: "Teklif talebi gönderdiğinizde Cube Objects'e hangi bilgiler ulaşır ve bu site neleri toplamaz.",
  },
  details: {
    title: "Detaylar",
    material: "Malzeme",
    width: "Genişlik",
    depth: "Derinlik",
    height: "Yükseklik",
    withNet: "File dahil yükseklik",
    production: "Üretim",
    toOrder: "Sipariş üzerine",
    photos: "Fotoğraflar",
  },
  ar: {
    open: "Odanızda görün",
    scan: "Telefonunuzla okutun ve orada aynı düğmeye dokunun. Parça odanızda gerçek boyutuyla görünür.",
  },
  quote: {
    title: "Teklif iste",
    intro: "Her parça sipariş üzerine üretilir. Aklınızdakini yazın; fiyat, üretim süresi ve teslimat bilgisini e-postayla iletelim.",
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
    reply: "Fiyat, üretim süresi ve teslimat bilgisini e-postayla göndereceğiz.",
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
  object: (lang: Lang, id: string) => `${prefix(lang)}/objects/${id}`,
  about: (lang: Lang) => `${prefix(lang)}/about`,
  privacy: (lang: Lang) => `${prefix(lang)}/privacy`,
};
