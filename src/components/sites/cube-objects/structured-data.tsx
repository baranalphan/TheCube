import { dictionary, paths, type Lang } from "./i18n";
import { LOGO } from "./logo";
import { absolute, sharePicture } from "./metadata";
import { objectDescription, objectBySlug, objectKind, objectMaterial, objectSlug } from "./objects";
import { CONTACT, SITE } from "./site";

/** Facts about the page for search engines. */
function StructuredData({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

export function StudioData({ lang }: { lang: Lang }) {
  const { email, phone, address } = CONTACT;
  return (
    <StructuredData
      data={{
        "@type": "Organization",
        name: SITE.name,
        url: absolute(paths.home(lang)),
        logo: absolute(LOGO),
        description: dictionary(lang).homeDescription,
        ...(email && { email }),
        ...(phone && { telephone: phone }),
        ...(address && { address }),
      }}
    />
  );
}

/** No price while the prices in objects.ts are placeholders: search engines would keep them. */
export function ObjectData({ lang, slug }: { lang: Lang; slug: string }) {
  const o = objectBySlug(slug);
  if (!o) return null;
  const [width, depth, height] = o.dim.split(" × ").map((value) => ({
    "@type": "QuantitativeValue",
    value: Number(value),
    unitCode: "MMT",
  }));
  return (
    <StructuredData
      data={{
        "@type": "Product",
        name: o.name,
        category: objectKind(o, lang),
        description: objectDescription(o, lang),
        material: objectMaterial(o, lang),
        image: absolute(sharePicture(o.id)),
        url: absolute(paths.object(lang, objectSlug(o))),
        brand: { "@type": "Brand", name: SITE.name },
        width,
        depth,
        height,
      }}
    />
  );
}
