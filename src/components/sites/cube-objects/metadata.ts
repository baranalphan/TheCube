import type { Metadata, Viewport } from "next";
import { dictionary, LANGS, paths, type Lang } from "./i18n";
import { objectDescription, objectMaterial, objectName, objectSize, OBJECTS } from "./objects";
import { ASSETS, SITE } from "./site";

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

const { NEXT_PUBLIC_SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;

/** Where the site is published, or "" while that is unknown. */
export const ORIGIN = NEXT_PUBLIC_SITE_URL
  ? new URL(NEXT_PUBLIC_SITE_URL).origin
  : VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${VERCEL_PROJECT_PRODUCTION_URL}`
    : "";

export const absolute = (path: string) => (path === "/" && ORIGIN ? ORIGIN : ORIGIN + path);

export const siteMetadata: Metadata = {
  metadataBase: ORIGIN ? new URL(ORIGIN) : undefined,
};

/** Made by scripts/cube-objects-pictures.mjs. */
export const sharePicture = (name: string) => `${ASSETS}/og/${name}.jpg`;

/** The same page in each language; English for readers of any other. */
export const languages = (path: (lang: Lang) => string) => ({
  ...Object.fromEntries(LANGS.map((lang) => [lang, path(lang)])),
  "x-default": path("en"),
});

const PICTURE_ALT = {
  en: "studio photo on the left of the cut, drawing on the right",
  tr: "kesitin solunda stüdyo fotoğrafı, sağında çizim",
};

function page(
  lang: Lang,
  title: string,
  description: string,
  path: (lang: Lang) => string,
  picture = { url: sharePicture("all"), alt: dictionary(lang).homeTitle },
): Metadata {
  const images = [{ ...picture, width: 1200, height: 630 }];
  return {
    title,
    description,
    alternates: {
      canonical: path(lang),
      languages: languages(path),
    },
    openGraph: {
      title,
      description,
      url: path(lang),
      siteName: SITE.name,
      locale: lang === "tr" ? "tr_TR" : "en_US",
      type: "website",
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export function homeMetadata(lang: Lang): Metadata {
  const t = dictionary(lang);
  return page(lang, t.homeTitle, t.homeDescription, paths.home);
}

export function articleMetadata(lang: Lang, name: "about" | "privacy"): Metadata {
  const { title, description } = dictionary(lang)[name];
  return page(lang, `${title} | ${SITE.name}`, description, paths[name]);
}

export function objectMetadata(lang: Lang, id: string): Metadata {
  const o = OBJECTS.find((piece) => piece.id === id);
  if (!o) return {};
  const name = objectName(o, lang);
  const description = `${objectDescription(o, lang)} ${objectMaterial(o, lang)}, ${objectSize(o)}.`;
  return page(lang, `${name} | ${SITE.name}`, description, (l) => paths.object(l, id), {
    url: sharePicture(id),
    alt: `${name}: ${PICTURE_ALT[lang]}`,
  });
}
