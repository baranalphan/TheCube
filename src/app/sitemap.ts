import type { MetadataRoute } from "next";
import { LANGS, paths, type Lang } from "@/components/sites/cube-objects/i18n";
import { absolute, languages, ORIGIN } from "@/components/sites/cube-objects/metadata";
import { OBJECTS, objectSlug } from "@/components/sites/cube-objects/objects";

/** Every page in both languages. Empty until the site knows its own address. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!ORIGIN) return [];
  const pages: ((lang: Lang) => string)[] = [
    paths.home,
    ...OBJECTS.map((o) => (lang: Lang) => paths.object(lang, objectSlug(o))),
    paths.about,
    paths.privacy,
  ];
  return pages.flatMap((path) =>
    LANGS.map((lang) => ({
      url: absolute(path(lang)),
      alternates: { languages: languages((l) => absolute(path(l))) },
    })),
  );
}
