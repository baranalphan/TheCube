/* eslint-disable @next/next/no-img-element */
"use client";

import { useRef, useState, type CSSProperties, type RefObject } from "react";
import { dictionary, type Lang } from "./i18n";
import { objectKind, viewName, type ObjectRecord } from "./objects";
import { PhotoViewer, type PhotoViewerHandle } from "./photo-viewer";
import { photo, photoStandIn } from "./photos";

const pad2 = (n: number) => String(n).padStart(2, "0");

interface PhotoStripProps {
  ref: RefObject<HTMLElement | null>;
  lang: Lang;
  object: ObjectRecord;
}

/** One photo in long brackets, and below it a ruler: every part of it is one view. */
export function PhotoStrip({ ref, lang, object: o }: PhotoStripProps) {
  const t = dictionary(lang);
  const [{ n, last }, setView] = useState({ n: 0, last: -1 });
  const button = useRef<HTMLButtonElement>(null);
  const viewer = useRef<PhotoViewerHandle>(null);
  const turnTo = (next: number) => setView((view) => (view.n === next ? view : { n: next, last: view.n }));

  return (
    <section
      ref={ref}
      className="co-strip"
      aria-label={t.photos}
      style={{ "--r": o.ar, "--w": o.ar > 1 ? 1.2 : 1 } as CSSProperties}
    >
      <button
        ref={button}
        type="button"
        className="co-shot"
        aria-label={`${o.name}, ${viewName(o, n, lang)}. ${t.openPhoto}`}
        onClick={() => button.current && viewer.current?.open(n, button.current.getBoundingClientRect())}
      >
        {/* The view one comes from fades away over the new one. */}
        {[n, last].map(
          (view, layer) =>
            view >= 0 && (
              <img
                key={`${view}-${layer ? "old" : "new"}`}
                className={layer ? "co-shot-old" : undefined}
                {...photo(o, view)}
                sizes="(max-width: 760px) 120px, 270px"
                style={{ backgroundImage: photoStandIn(o, view) }}
                alt=""
              />
            ),
        )}
      </button>
      <p className="co-view">
        <span>{viewName(o, n, lang)}</span>
        <span>
          {pad2(n + 1)} / {pad2(o.shots)}
        </span>
      </p>
      <div className="co-ruler">
        {o.views.map((view, i) => (
          <button
            key={view}
            type="button"
            aria-label={viewName(o, i, lang)}
            aria-current={i === n}
            style={{ "--from": n > last === (i === n) ? "0%" : "100%" } as CSSProperties}
            onPointerEnter={(e) => e.pointerType !== "touch" && turnTo(i)}
            onClick={() => turnTo(i)}
          >
            <i />
          </button>
        ))}
      </div>
      <PhotoViewer ref={viewer} lang={lang} object={o} label={`${o.name}, ${objectKind(o, lang)}`} />
    </section>
  );
}
