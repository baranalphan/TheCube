/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { dictionary, paths, type Lang } from "./i18n";
import { objectKind, objectSlug, OBJECTS } from "./objects";
import { ASSETS } from "./site";

interface RailProps {
  lang: Lang;
  current: number;
  onOpen(index: number, e: MouseEvent): void;
}

/**
 * All pieces in one row, a drawer of small photos with a ruler under it. The black mark is on the
 * piece one is on, or on the one the pointer is over; its name hangs below.
 */
export function Rail({ lang, current, onOpen }: RailProps) {
  const t = dictionary(lang);
  const [over, setOver] = useState<number | null>(null);
  const list = useRef<HTMLElement>(null);
  const marked = over ?? current;

  useEffect(() => {
    // Where the row is wider than the page, the piece on show comes to its middle.
    const row = list.current;
    const cell = row?.querySelectorAll("a")[current];
    if (!row || !cell) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { left, width } = cell.getBoundingClientRect();
    row.scrollBy({ left: left + width / 2 - row.clientWidth / 2, behavior: still ? "auto" : "smooth" });
  }, [current]);

  return (
    <nav ref={list} className="co-rail" aria-label={t.all} onPointerLeave={() => setOver(null)}>
      <p>{t.objects}</p>
      <div className="co-cells">
        {OBJECTS.map((o, i) => (
          <a
            key={o.id}
            href={paths.object(lang, objectSlug(o))}
            aria-label={`${o.name}, ${objectKind(o, lang)}`}
            aria-current={i === current ? "page" : undefined}
            onPointerEnter={(e) => e.pointerType !== "touch" && setOver(i)}
            onClick={(e) => {
              setOver(null);
              onOpen(i, e);
            }}
          >
            <img src={`${ASSETS}/rail/${o.id}.webp`} alt="" width={168} height={168} />
          </a>
        ))}
        <i className="co-mark" style={{ "--n": marked } as CSSProperties} aria-hidden>
          <span>{OBJECTS[marked].name}</span>
        </i>
      </div>
      <p>
        {String(marked + 1).padStart(2, "0")} / {OBJECTS.length}
      </p>
    </nav>
  );
}
