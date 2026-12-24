/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { CSSProperties, MouseEvent, Ref } from "react";
import { dictionary, paths, type Lang } from "./i18n";
import { objectMaterial, objectName, objectSize, OBJECTS, type ObjectRecord } from "./objects";
import { flat, FLOOR, lattice, placeOf, SQUARE } from "./places";
import { ASSETS } from "./site";

type Spot = [number, number];

/** Space between a piece and its measurements, metres. */
const OFF = 0.13;

/** The floor: squares of 50 cm, and ten to a metre between them. */
const LINES = lattice(SQUARE);
const FINE_LINES = lattice(SQUARE / 5, 5);

const path = (...lines: Spot[][]) =>
  lines.map((line) => `M${line.map(([x, y]) => `${x.toFixed(4)} ${y.toFixed(4)}`).join("L")}`).join("");

/** The box of the piece on the floor, behind and before the picture, and its three measurements. */
function lines(o: ObjectRecord) {
  const [x0, y0] = o.lo;
  const [x1, y1, top] = o.hi;
  const near = (z: number) => flat(x0, y0, z);
  const right = (z: number) => flat(x1, y0, z);
  const far = (z: number) => flat(x1, y1, z);
  const left = (z: number) => flat(x0, y1, z);
  const [width, depth, height] = o.dim.split(" × ");
  const measures = [
    // Along the floor on both near sides, and up the left corner.
    { mm: width, a: flat(o.lo[0], y0 - OFF, 0), b: flat(o.hi[0], y0 - OFF, 0), from: [flat(o.lo[0], y0, 0), flat(o.hi[0], y0, 0)], away: [0.17, 0.1] },
    { mm: depth, a: flat(x0 - OFF, o.lo[1], 0), b: flat(x0 - OFF, o.hi[1], 0), from: [flat(x0, o.lo[1], 0), flat(x0, o.hi[1], 0)], away: [-0.17, 0.1] },
  ].map(({ mm, a, b, from, away }) => ({ mm, a, b, from, at: [(a[0] + b[0]) / 2 + away[0], (a[1] + b[1]) / 2 + away[1]] }));
  const [lx, ly] = left(0);
  const up = (Number(height) / 1000) * 0.8660254;
  measures.push({
    mm: height,
    a: [lx - OFF, ly],
    b: [lx - OFF, ly - up],
    from: [[lx, ly], [lx, ly - up]],
    at: [lx - OFF, ly - up / 2],
  });
  const slash = ([x, y]: Spot): Spot[] => [[x - 0.022, y + 0.022], [x + 0.022, y - 0.022]];
  return {
    base: path([left(0), near(0), right(0), far(0), left(0)]),
    sides: path([left(0), near(0), right(0)]),
    back: path([far(0), far(top)]),
    front: path([left(0), left(top), far(top), right(top), right(0)], [left(top), near(top), right(top)], [near(0), near(top)]),
    measured: path(...measures.flatMap(({ a, b }) => [[a, b], slash(a), slash(b)])),
    extended: path(...measures.flatMap(({ a, b, from }) => [[from[0], a], [from[1], b]])),
    labels: measures.map(({ mm, at }) => ({ mm, at })),
  };
}

const PIECES = OBJECTS.map((o) => ({ o, place: placeOf(o), ...lines(o) }));

/** Lengths in metres for cube.css, which knows how many pixels one takes. */
const vars = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, Number(value.toFixed(4))])) as CSSProperties;

interface LineupProps {
  lang: Lang;
  /** Loads the pictures at once; otherwise when the line-up comes into view. */
  eager: boolean;
  onOpen(index: number, picture: HTMLElement, event: MouseEvent<HTMLAnchorElement>): void;
  ref: Ref<HTMLElement>;
  hidden: boolean;
}

/** Every piece on one floor of squares, each in its cage, all at the same true scale. */
export function Lineup({ lang, eager, onOpen, ref, hidden }: LineupProps) {
  const t = dictionary(lang);
  const loading = eager ? "eager" : "lazy";
  return (
    <section ref={ref} className="co-list" aria-label={t.all} hidden={hidden}>
      <h1 className="co-sr">{t.allLabel}</h1>
      <div className="co-floor" style={vars({ "down-wide": FLOOR.wide.down, "down-narrow": FLOOR.narrow.down })}>
        <svg className="co-lattice" viewBox="0 0 1 1" aria-hidden>
          <path d={FINE_LINES} strokeOpacity={0.06} />
          <path d={LINES} strokeOpacity={0.24} />
        </svg>
        <svg className="co-tile" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden>
          <path d="M50 0L100 25L50 50L0 25Z" />
        </svg>
        <ol>
          {PIECES.map(({ o, place, base, sides, back, front, measured, extended, labels }, index) => (
            <li
              key={o.id}
              style={vars({
                "wide-x": place.wide[0],
                "wide-y": place.wide[1],
                "narrow-x": place.narrow[0],
                "narrow-y": place.narrow[1],
                left: o.iso[0],
                w: o.iso[1] - o.iso[0],
                up: o.iso[3],
                h: o.iso[3] - o.iso[2],
                margin: o.iso[4],
              })}
            >
              <a
                href={paths.object(lang, o.id)}
                data-index={index}
                aria-label={`${objectName(o, lang)}, ${objectSize(o)}`}
                onClick={(e) => {
                  const picture = e.currentTarget.querySelector<HTMLElement>(".co-pic");
                  if (picture) onOpen(index, picture, e);
                }}
              >
                <span className="co-pic">
                  <i className="co-lamp" />
                  <svg className="co-base" viewBox="0 0 1 1" aria-hidden>
                    <path d={base} />
                  </svg>
                  <svg className="co-cage" viewBox="0 0 1 1" aria-hidden>
                    <path d={back} />
                  </svg>
                  <img className="co-drawn" src={`${ASSETS}/index/${o.id}.webp`} alt="" loading={loading} />
                  <img
                    className="co-steeled"
                    src={`${ASSETS}/solid/${o.id}.webp`}
                    alt={`${objectName(o, lang)}, ${objectMaterial(o, lang)}`}
                    loading={loading}
                    fetchPriority="low"
                  />
                  <svg className="co-cage" viewBox="0 0 1 1" aria-hidden>
                    <path d={front} />
                  </svg>
                  <svg className="co-sides" viewBox="0 0 1 1" aria-hidden>
                    <path d={sides} />
                  </svg>
                  <span className="co-measures" aria-hidden>
                    <svg viewBox="0 0 1 1">
                      <path className="co-extended" d={extended} />
                      <path d={measured} />
                    </svg>
                    {labels.map(({ mm, at }, i) => (
                      <small key={i} style={vars({ x: at[0], y: at[1] })}>
                        {mm}
                      </small>
                    ))}
                  </span>
                </span>
                <span className="co-name">{objectName(o, lang)}</span>
                <span className="co-dim">{o.dim}</span>
              </a>
            </li>
          ))}
        </ol>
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
