"use client";

import { ArButton } from "./ar-button";
import { dictionary, type Lang } from "./i18n";
import {
  objectDescription,
  objectKind,
  objectMaterial,
  objectPrice,
  objectSize,
  objectTexts,
  type ObjectRecord,
} from "./objects";

interface DetailsProps {
  lang: Lang;
  object: ObjectRecord;
  onQuote(): void;
}

/** Text, price, material and measurements of one piece. */
export function Details({ lang, object, onQuote }: DetailsProps) {
  const t = dictionary(lang);
  const [width, depth, height] = object.dim.split(" × ");
  /** The net stands above the top that the size is given for. */
  const overall = Math.round(object.hi[2] * 10000) / 10;
  const number = new Intl.NumberFormat(lang, { useGrouping: false });

  const texts = objectTexts(object, lang);
  const [lead, ...more] = texts?.text ?? [objectDescription(object, lang)];
  const price = objectPrice(object, lang);

  const facts = [
    [t.details.kind, objectKind(object, lang)],
    ...(price ? [[t.details.price, price]] : []),
    ...(texts
      ? [
          [t.details.dimensions, objectSize(object)],
          [t.details.materialAndFinish, texts.material],
          [t.details.weight, texts.weight],
          [t.details.production, texts.production],
        ]
      : [
          [t.details.material, objectMaterial(object, lang)],
          [t.details.width, `${width} mm`],
          [t.details.depth, `${depth} mm`],
          [t.details.height, `${height} mm`],
          ...(overall > Number(height) ? [[t.details.withNet, `${number.format(overall)} mm`]] : []),
          [t.details.production, t.details.toOrder],
        ]),
  ];

  return (
    <div className="co-details">
      <div className="co-text">
        <p className="co-lead">{lead}</p>
        {more.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="co-actions">
        <button type="button" className="co-par" onClick={onQuote}>
          {t.quote.title}
        </button>
        <ArButton lang={lang} object={object} />
      </div>
    </div>
  );
}
