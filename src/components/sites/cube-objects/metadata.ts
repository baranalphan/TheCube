import type { Metadata, Viewport } from "next";
import { dictionary, LANGS, paths, type Lang } from "./i18n";
import { objectDescription, objectMaterial, objectName, objectSize, OBJECTS } from "./objects";
import { SITE } from "./site";

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

/** Absolute addresses need the deployed origin: set NEXT_PUBLIC_SITE_URL. */
export const siteMetadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : undefined,
};

function page(lang: Lang, title: string, description: string, path: (lang: Lang) => string): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: path(lang),
      languages: Object.fromEntries(LANGS.map((l) => [l, path(l)])),
    },
    openGraph: { title, description, siteName: SITE.name, locale: lang === "tr" ? "tr_TR" : "en_US", type: "website" },
    twitter: { card: "summary_large_image", title, description },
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
  const description = `${objectDescription(o, lang)} ${objectMaterial(o, lang)}, ${objectSize(o)}.`;
  return page(lang, `${objectName(o, lang)} | ${SITE.name}`, description, (l) => paths.object(l, id));
}
