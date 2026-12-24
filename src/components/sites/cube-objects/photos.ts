import type { Localized } from "./i18n";
import { ASSETS } from "./site";

export interface Photo {
  src: string;
  thumb: string;
  width: number;
  height: number;
  alt: Localized;
}

const photo = (id: string, n: number, width: number, height: number, en: string, tr: string): Photo => ({
  src: `${ASSETS}/detail/${id}-${n}.jpg`,
  thumb: `${ASSETS}/detail/${id}-${n}-s.jpg`,
  width,
  height,
  alt: { en, tr },
});

/** Further views of a piece. Add the files to public/sites/cube-objects/detail and list them here. */
export const PHOTOS: Record<string, Photo[]> = {
  "ping-pong-table": [
    photo("ping-pong-table", 1, 2000, 1333, "Three-quarter view", "Çapraz görünüş"),
    photo("ping-pong-table", 2, 2000, 1333, "From above", "Üstten görünüş"),
    photo("ping-pong-table", 3, 2000, 1333, "From above, against the dark", "Üstten görünüş, karanlık fonda"),
    photo("ping-pong-table", 4, 2000, 1333, "Long side", "Uzun kenar"),
    photo("ping-pong-table", 5, 2000, 1333, "Long side, lit from behind", "Uzun kenar, arkadan ışıkla"),
    photo("ping-pong-table", 6, 1600, 2000, "Low view in the dark", "Karanlıkta alçak açı"),
    photo("ping-pong-table", 7, 1600, 2000, "Short end", "Kısa kenar"),
    photo("ping-pong-table", 8, 1600, 2000, "Short end, against the dark", "Kısa kenar, karanlık fonda"),
  ],
};
