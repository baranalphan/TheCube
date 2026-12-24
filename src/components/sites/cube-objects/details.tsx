/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { ArButton } from "./ar-button";
import { dictionary, type Lang } from "./i18n";
import { Lightbox } from "./lightbox";
import { objectDescription, objectMaterial, objectName, type ObjectRecord } from "./objects";
import { PHOTOS } from "./photos";

interface DetailsProps {
  lang: Lang;
  object: ObjectRecord;
  onQuote(): void;
}

/** Material, measurements and further photos of one piece. */
export function Details({ lang, object, onQuote }: DetailsProps) {
  const t = dictionary(lang);
  const photos = PHOTOS[object.id] ?? [];
  const [open, setOpen] = useState<number | null>(null);
  const [width, depth, height] = object.dim.split(" × ");
  /** The net stands above the top that the size is given for. */
  const overall = Math.round(object.hi[2] * 10000) / 10;
  const number = new Intl.NumberFormat(lang, { useGrouping: false });

  const facts = [
    [t.details.material, objectMaterial(object, lang)],
    [t.details.width, `${width} mm`],
    [t.details.depth, `${depth} mm`],
    [t.details.height, `${height} mm`],
    ...(overall > Number(height) ? [[t.details.withNet, `${number.format(overall)} mm`]] : []),
    [t.details.production, t.details.toOrder],
  ];

  return (
    <div className="co-details">
      <p className="co-lead">{objectDescription(object, lang)}</p>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {photos.length > 0 && (
        <section>
          <h3>{t.details.photos}</h3>
          <ul className="co-thumbs">
            {photos.map((photo, i) => (
              <li key={photo.src}>
                <button type="button" aria-label={photo.alt[lang]} onClick={() => setOpen(i)}>
                  <img src={photo.thumb} alt="" loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="co-actions">
        <button type="button" className="co-par" onClick={onQuote}>
          {t.quote.title}
        </button>
        <ArButton lang={lang} object={object} />
      </div>
      {open !== null && (
        <Lightbox
          lang={lang}
          title={objectName(object, lang)}
          photos={photos}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
