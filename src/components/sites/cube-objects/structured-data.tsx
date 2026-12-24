import { dictionary, paths, type Lang } from "./i18n";
import { absolute, sharePicture } from "./metadata";
import { objectDescription, objectMaterial, objectName, OBJECTS } from "./objects";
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
        logo: absolute(SITE.logo),
        description: dictionary(lang).homeDescription,
        ...(email && { email }),
        ...(phone && { telephone: phone }),
        ...(address && { address }),
      }}
    />
  );
}

/** No price: every piece is quoted. */
export function ObjectData({ lang, id }: { lang: Lang; id: string }) {
  const o = OBJECTS.find((piece) => piece.id === id);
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
        name: objectName(o, lang),
        description: objectDescription(o, lang),
        material: objectMaterial(o, lang),
        image: absolute(sharePicture(o.id)),
        url: absolute(paths.object(lang, o.id)),
        brand: { "@type": "Brand", name: SITE.name },
        width,
        depth,
        height,
      }}
    />
  );
}
