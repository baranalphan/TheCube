/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { CSSProperties, MouseEvent, Ref } from "react";
import { dictionary, paths, type Lang } from "./i18n";
import { objectMaterial, objectName, objectSize, OBJECTS, type ObjectRecord } from "./objects";
import { ASSETS } from "./site";

const ROWS = [OBJECTS.slice(0, 6), OBJECTS.slice(6)];
/** Room for the longest name, px. */
const LABEL = 132;
const GAP = 18;
/** Header, scale line, spacing and the names under both rows, px. */
const AROUND = 92 + 70 + 30 + 58 * ROWS.length;

const width = (o: ObjectRecord) => o.iso[1] - o.iso[0];
const height = (o: ObjectRecord) => o.iso[3] - o.iso[2];
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/**
 * Pixels per metre, as CSS: the largest scale at which both rows fit the page without scrolling.
 * A piece takes the width of its picture or of its name, whichever is wider, so a row fits when
 * its widest k pieces fit beside n − k names, for every k. The server can send it, so the line-up
 * stands in place before any script runs.
 */
const SCALE = (() => {
  const limits = ROWS.flatMap((row) => {
    const widths = row.map(width).sort((a, b) => b - a);
    const gaps = GAP * (row.length - 1);
    return widths.map((_, i) => {
      const names = LABEL * (row.length - i - 1);
      return `(100vw - 2 * var(--side) - ${gaps + names}px) / ${sum(widths.slice(0, i + 1)).toFixed(4)}`;
    });
  });
  const tall = sum(ROWS.map((row) => Math.max(...row.map(height))));
  return `max(40px, min(230px, (100svh - ${AROUND}px) / ${tall.toFixed(4)}, ${limits.join(", ")}))`;
})();

interface LineupProps {
  lang: Lang;
  /** Loads the pictures at once; otherwise when the line-up comes into view. */
  eager: boolean;
  onOpen(index: number, picture: HTMLElement, event: MouseEvent<HTMLAnchorElement>): void;
  ref: Ref<HTMLElement>;
  hidden: boolean;
}

/** Every piece on one page, at the same true scale. */
export function Lineup({ lang, eager, onOpen, ref, hidden }: LineupProps) {
  const t = dictionary(lang);
  const loading = eager ? "eager" : "lazy";
  return (
    <section ref={ref} className="co-list" aria-label={t.all} hidden={hidden} style={{ "--wide": SCALE } as CSSProperties}>
      <h1 className="co-sr">{t.allLabel}</h1>
      <div className="co-rows">
        {ROWS.map((row) => (
          <ol key={row[0].id} className="co-row">
            {row.map((o) => {
              const index = OBJECTS.indexOf(o);
              return (
                <li key={o.id}>
                  <a
                    href={paths.object(lang, o.id)}
                    data-index={index}
                    aria-label={`${objectName(o, lang)}, ${objectSize(o)}`}
                    onClick={(e) => {
                      const picture = e.currentTarget.querySelector<HTMLElement>(".co-pic");
                      if (picture) onOpen(index, picture, e);
                    }}
                  >
                    <span className="co-pic" style={{ "--w": width(o), "--h": height(o), "--margin": o.iso[4] } as CSSProperties}>
                      <img className="co-drawn" src={`${ASSETS}/index/${o.id}.webp`} alt="" loading={loading} />
                      <img
                        className="co-steeled"
                        src={`${ASSETS}/solid/${o.id}.webp`}
                        alt={`${objectName(o, lang)}, ${objectMaterial(o, lang)}`}
                        loading={loading}
                        fetchPriority="low"
                      />
                    </span>
                    <span className="co-name">{objectName(o, lang)}</span>
                    <span className="co-dim">{o.dim}</span>
                  </a>
                </li>
              );
            })}
          </ol>
        ))}
      </div>
      <div className="co-ground">
        <p className="co-scale">
          <i />
          <span>{t.scale}</span>
        </p>
        <Link className="co-link" href={paths.privacy(lang)}>
          {t.privacy.title}
        </Link>
      </div>
    </section>
  );
}
