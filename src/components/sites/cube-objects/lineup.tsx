/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type MouseEvent, type RefObject } from "react";
import { Field } from "./engine/field";
import type { Point } from "./engine/util";
import { dictionary, paths, type Lang } from "./i18n";
import { objectMaterial, objectName, objectSize, OBJECTS } from "./objects";
import { Panel } from "./panel";
import { boundsOf, cageOf, cornersOf, CUBE, flat, lattice, SQUARE, type Cage, type Spot } from "./places";
import { ASSETS } from "./site";

/** The floor: squares of 10 cm, every fifth line stronger. */
const LINES = lattice(SQUARE);
const FINE_LINES = lattice(CUBE, SQUARE / CUBE);
/** The lines around a cage glow this far out, metres. */
const GLOW = 0.8;

const pad2 = (n: number) => String(n).padStart(2, "0");

const path = (...lines: Spot[][]) =>
  lines.map((line) => `M${line.map(([x, y]) => `${Number(x.toFixed(4))} ${Number(y.toFixed(4))}`).join("L")}`).join("");

/** Lines of a cage and of the floor around it, in metres from the middle of its foot. */
function drawing(cage: Cage) {
  const { X, Y, Z, cubes } = cage;
  const [nx, ny, nz] = cubes;
  const [near, right, far, left, nearUp, rightUp, farUp, leftUp] = cornersOf(cage);
  const each = (count: number, line: (at: number) => Spot[]) => Array.from({ length: count }, (_, i) => line(i));
  const across = (i: number) => -X + i * CUBE;
  const along = (i: number) => -Y + i * CUBE;
  const out = GLOW / CUBE;
  return {
    foot: path([near, right, far, left, near]),
    squares: path(
      ...each(nx - 1, (i) => [flat(across(i + 1), -Y), flat(across(i + 1), Y)]),
      ...each(ny - 1, (i) => [flat(-X, along(i + 1)), flat(X, along(i + 1))]),
    ),
    // The cubes on the two walls at the back.
    walls: path(
      ...each(nx - 1, (i) => [flat(across(i + 1), Y), flat(across(i + 1), Y, Z)]),
      ...each(ny - 1, (i) => [flat(X, along(i + 1)), flat(X, along(i + 1), Z)]),
      ...each(nz - 1, (i) => [flat(-X, Y, (i + 1) * CUBE), flat(X, Y, (i + 1) * CUBE), flat(X, -Y, (i + 1) * CUBE)]),
    ),
    back: path([right, far, left], [far, farUp]),
    front: path([left, near, right, rightUp, farUp, leftUp, left], [leftUp, nearUp, rightUp], [near, nearUp]),
    around: path(
      ...each(nx + 2 * out + 1, (i) => [flat(across(i - out), -Y - GLOW), flat(across(i - out), Y + GLOW)]),
      ...each(ny + 2 * out + 1, (i) => [flat(-X - GLOW, along(i - out)), flat(X + GLOW, along(i - out))]),
    ),
    // A circle that fills the glowing part of the floor, as it lies in this view.
    circle: `matrix(${[...flat(X + GLOW, 0), ...flat(0, Y + GLOW)].map((v) => Number(v.toFixed(4))).join(" ")} 0 0)`,
  };
}

const CAGES = OBJECTS.map(cageOf);
const PIECES = OBJECTS.map((o, i) => ({ o, cage: CAGES[i], lines: drawing(CAGES[i]) }));
const BOUNDS = boundsOf(CAGES);

/** Lengths in metres for cube.css, which knows how many pixels one takes. */
const vars = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, Number(value.toFixed(4))])) as CSSProperties;

/** Places of a piece, its pictures and the box that opens over its steel, metres. */
function measures({ o, cage }: (typeof PIECES)[number]): CSSProperties {
  const { X, Y, Z } = cage;
  const [u, v] = flat(cage.x, cage.y);
  const [u0, u1, v0, v1, margin] = o.iso;
  const wide = (X + Y) * Math.SQRT2;
  const rise = Z * 0.8660254;
  const high = wide / 2 + rise;
  const share = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`;
  return {
    ...vars({ x: u, y: v, left: u0, w: u1 - u0, up: v1, h: v1 - v0, margin, wide, high, rise, foot: wide / 4 }),
    // The upper edge of the box is the back of the plane that climbs through the cage.
    "--roof": `0 ${share(X * Math.SQRT1_2, high)}, ${share(X, X + Y)} 0, 100% ${share(Y * Math.SQRT1_2, high)}`,
    zIndex: 100 - Math.round((cage.x + cage.y) * 5),
  } as CSSProperties;
}

/** The outline of a cage for the area that takes the pointer. */
function hitArea(cage: Cage): CSSProperties {
  const corners = cornersOf(cage);
  const [xs, ys] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const outline = [0, 1, 5, 6, 7, 3].map((i) => corners[i]);
  const share = (v: number, a: number, b: number) => `${(((v - a) / (b - a)) * 100).toFixed(2)}%`;
  return {
    ...vars({ "a-x": x0, "a-y": y0, "a-w": x1 - x0, "a-h": y1 - y0 }),
    clipPath: `polygon(${outline.map(([x, y]) => `${share(x, x0, x1)} ${share(y, y0, y1)}`).join(",")})`,
  };
}

const Lines = ({ name, d, children }: { name: string; d?: string; children?: React.ReactNode }) => (
  <svg className={name} viewBox="0 0 1 1" aria-hidden>
    {children}
    {d && <path d={d} />}
  </svg>
);

interface LineupProps {
  lang: Lang;
  ref: RefObject<HTMLElement | null>;
  hidden: boolean;
  /** The piece that was on show before the visitor came back here, or -1. */
  from: RefObject<number>;
  /** Whether the index is open. */
  index: boolean;
  onCloseIndex(): void;
  /** `origin` is where the cage stands on the page. */
  onOpen(index: number, origin: Point[], event: MouseEvent<HTMLAnchorElement>): void;
}

/**
 * The first page: every piece at its true size in a cage of 10 cm cubes, on one floor of squares
 * that leans toward the crosshair. engine/field.ts moves it; without it the page still stands.
 */
export function Lineup({ lang, ref, hidden, from, index, onCloseIndex, onOpen }: LineupProps) {
  const t = dictionary(lang);
  const field = useRef<Field | null>(null);
  /** The dark opening belongs to the first visit only. */
  const opened = useRef(false);

  useEffect(() => {
    if (!ref.current) return;
    const tags = OBJECTS.map((o, i) => ({
      title: `${dictionary(lang).object} ${pad2(i + 1)}`,
      lines: [objectName(o, lang), objectSize(o), `${CAGES[i].cubes.join(" × ")} ${dictionary(lang).cubes}`],
    }));
    const instance = new Field(ref.current, CAGES, tags);
    field.current = instance;
    return () => {
      field.current = null;
      opened.current = false;
      instance.dispose();
    };
  }, [lang, ref]);

  useEffect(() => {
    if (hidden) {
      opened.current = true;
      field.current?.stop();
    } else if (opened.current) field.current?.back(from.current);
    else {
      opened.current = true;
      field.current?.open();
    }
  }, [hidden, from, lang]);

  useEffect(() => {
    if (field.current) field.current.pin = index;
  }, [index]);

  const open = (i: number) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (field.current) onOpen(i, field.current.corners(i), e);
  };

  return (
    <>
      <section ref={ref} className="co-list" aria-label={t.all} hidden={hidden}>
        <h1 className="co-sr">{t.allLabel}</h1>
        <div
          className="co-ground"
          style={vars({ "mid-x": (BOUNDS.left + BOUNDS.right) / 2, "mid-y": (BOUNDS.top + BOUNDS.bottom) / 2 })}
        >
          <Lines name="co-lattice">
            <path d={FINE_LINES} strokeOpacity={0.045} />
            <path d={LINES} strokeOpacity={0.15} />
          </Lines>
        </div>
        <canvas className="co-storm" aria-hidden />
        <ol
          className="co-things"
          style={vars({ "mid-x": (BOUNDS.left + BOUNDS.right) / 2, "mid-y": (BOUNDS.top + BOUNDS.bottom) / 2 })}
        >
          {PIECES.map((piece, i) => {
            const { o, cage, lines } = piece;
            return (
              <li key={o.id} className="co-thing" style={measures(piece)}>
                <Lines name="co-around">
                  <radialGradient
                    id={`co-g${i}`}
                    gradientUnits="userSpaceOnUse"
                    cx={0}
                    cy={0}
                    r={1}
                    gradientTransform={lines.circle}
                  >
                    <stop stopColor="#fff" stopOpacity={0.34} />
                    <stop offset={0.6} stopColor="#fff" stopOpacity={0.2} />
                    <stop offset={1} stopColor="#fff" stopOpacity={0} />
                  </radialGradient>
                  <path d={lines.around} stroke={`url(#co-g${i})`} />
                </Lines>
                <Lines name="co-foot-print">
                  <path d={lines.foot} fill="#fff" fillOpacity={0.05} strokeOpacity={0} />
                  <path d={lines.squares} strokeOpacity={0.14} />
                  <path d={lines.back} strokeOpacity={0.3} />
                </Lines>
                <Lines name="co-walls" d={lines.walls} />
                <img className="co-drawn" src={`${ASSETS}/index/${o.id}.webp`} alt="" />
                <span className="co-steel-box">
                  <img
                    className="co-steeled"
                    src={`${ASSETS}/solid/${o.id}.webp`}
                    alt={`${objectName(o, lang)}, ${objectMaterial(o, lang)}`}
                    fetchPriority="low"
                  />
                </span>
                <span className="co-flash" aria-hidden>
                  <img className="co-drawn" src={`${ASSETS}/lit/${o.id}.webp`} alt="" fetchPriority="low" />
                  <Lines name="co-flash-cage" d={lines.front} />
                </span>
                <Lines name="co-plane">
                  <path d={lines.foot} className="co-plane-glow" />
                  <path d={lines.foot} fill="#fff" fillOpacity={0.15} />
                  <path d={lines.squares} strokeOpacity={0.5} />
                </Lines>
                <Lines name="co-cage" d={lines.front} />
                <small aria-hidden>{pad2(i + 1)}</small>
                <a
                  href={paths.object(lang, o.id)}
                  data-index={i}
                  aria-label={`${objectName(o, lang)}, ${objectSize(o)}`}
                  draggable={false}
                  style={hitArea(cage)}
                  onClick={open(i)}
                />
              </li>
            );
          })}
        </ol>
        <div className="co-veil" aria-hidden />
        <div className="co-aim" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <b />
          <div className="co-aim-tag">
            <p className="co-par" />
            <div>
              <p />
              <p />
              <p />
            </div>
          </div>
        </div>
        <div className="co-edge">
          <Link className="co-link" href={paths.privacy(lang)}>
            {t.privacy.title}
          </Link>
          <p>{t.scale}</p>
        </div>
      </section>
      {!hidden && (
        <Panel lang={lang} open={index} title={t.index} onClose={onCloseIndex}>
          <ol className="co-index">
            {PIECES.map(({ o, cage }, i) => (
              <li key={o.id}>
                <a
                  href={paths.object(lang, o.id)}
                  onClick={open(i)}
                  onPointerEnter={() => field.current?.glide(i)}
                  onFocus={() => field.current?.glide(i)}
                >
                  <span>{pad2(i + 1)}</span>
                  <span>{objectName(o, lang)}</span>
                  <span>{cage.cubes.join(" × ")}</span>
                </a>
              </li>
            ))}
          </ol>
          <p className="co-index-end">
            <Link className="co-link" href={paths.about(lang)}>
              {t.about.title}
            </Link>
            <Link className="co-link" href={paths.privacy(lang)}>
              {t.privacy.title}
            </Link>
          </p>
        </Panel>
      )}
    </>
  );
}
