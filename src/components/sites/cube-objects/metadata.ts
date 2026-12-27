import type { Metadata, Viewport } from "next";
import { dictionary, LANGS, paths, type Lang } from "./i18n";
import { objectBySlug, objectDescription, objectKind, objectMaterial, objectSize, objectSlug } from "./objects";
import { ASSETS, SITE } from "./site";

export const viewport: Viewport = {
  themeColor: "#eeeeec",
  colorScheme: "light",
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

export function objectMetadata(lang: Lang, slug: string): Metadata {
  const o = objectBySlug(slug);
  if (!o) return {};
  const description = `${objectDescription(o, lang)} ${objectMaterial(o, lang)}, ${objectSize(o)}.`;
  return page(
    lang,
    dictionary(lang).objectTitle(o.name, objectKind(o, lang)),
    description,
    (l) => paths.object(l, objectSlug(o)),
    {
      url: sharePicture(o.id),
      alt: `${o.name}, ${objectKind(o, lang)}`,
    },
  );
}
