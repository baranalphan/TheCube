/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Article, Contact } from "./article";
import { dictionary, paths, type Lang } from "./i18n";
import { QuoteForm } from "./quote-form";
import { OBJECTS } from "./objects";
import { photo } from "./photos";

/** Draft: only what the designer's document states. The studio's own story is still to come. */
const TEXT = {
  en: {
    lead: "Cube Object makes furniture from sheet metal, one order at a time.",
    picture: "LIFTÉ, ping pong table, in the studio",
    sections: [
      [
        "The pieces",
        "The collection has eleven pieces, from a nightstand to a full-size ping pong table. Ten are made of brushed stainless steel, the ping pong table of brushed aluminium.",
      ],
      [
        "Made to order",
        "There is no stock and no basket. Tell us which piece you want and where it should go, and we reply with a quote, lead time and delivery.",
      ],
      [
        "True to size",
        "All sizes are in millimetres, and on the first page every piece stands at the same scale. The 3D models have the exact outer dimensions; small parts such as screws are left out.",
      ],
    ],
  },
  tr: {
    lead: "Cube Object metal levhadan mobilya üretir; her parça siparişle başlar.",
    picture: "LIFTÉ, masa tenisi masası, stüdyoda",
    sections: [
      [
        "Parçalar",
        "Koleksiyonda komodinden tam ölçülü masa tenisi masasına kadar on bir parça var. Onu fırçalı paslanmaz çelikten, masa tenisi masası fırçalı alüminyumdan üretilir.",
      ],
      [
        "Sipariş üzerine",
        "Stok ve sepet yok. Hangi parçayı nereye istediğinizi yazın; teklifimiz, üretim süresi ve teslimat bilgisiyle dönelim.",
      ],
      [
        "Gerçek ölçü",
        "Bütün ölçüler milimetredir ve ilk sayfada her parça aynı ölçekte durur. 3D modellerin dış ölçüleri birebirdir; vida gibi küçük parçalar gösterilmez.",
      ],
    ],
  },
} satisfies Record<Lang, { lead: string; picture: string; sections: string[][] }>;

const PICTURE = OBJECTS.find((o) => o.id === "ping-pong-table") ?? OBJECTS[0];

export function About({ lang }: { lang: Lang }) {
  const t = dictionary(lang);
  const { lead, picture, sections } = TEXT[lang];
  return (
    <Article lang={lang} title={t.about.title} path={paths.about}>
      <p className="co-lead">{lead}</p>
      <img className="co-wide-picture" {...photo(PICTURE, 4)} sizes="(max-width: 1040px) 100vw, 1000px" alt={picture} />
      {sections.map(([title, text]) => (
        <section key={title}>
          <h2>{title}</h2>
          <p>{text}</p>
        </section>
      ))}
      <section>
        <h2>{t.quote.title}</h2>
        <div>
          <Contact />
          <QuoteForm lang={lang} piece="" />
        </div>
      </section>
      <p className="co-article-end">
        <Link href={paths.privacy(lang)}>{t.privacy.title}</Link>
      </p>
    </Article>
  );
}
