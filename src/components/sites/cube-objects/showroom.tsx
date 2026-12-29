"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { DETAILS_HASH } from "./ar-button";
import { Details } from "./details";
import type { View3dState } from "./engine/object-page";
import { Stage } from "./engine/stage";
import { dictionary, otherLang, paths, type Lang } from "./i18n";
import { Logo } from "./logo";
import { indexFromPath, objectKind, objectPrice, OBJECTS, objectSize, objectSlug } from "./objects";
import { Panel } from "./panel";
import { PhotoStrip } from "./photo-strip";
import { QuoteForm } from "./quote-form";
import { Rail } from "./rail";
import { SITE } from "./site";
import "./cube.css";

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Follows a link inside this page, unless the click asks for a new tab. */
const stay = (e: MouseEvent, action: () => void) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  action();
};

const COARSE = "(pointer: coarse)";
const watchPointer = (onChange: () => void) => {
  const query = window.matchMedia(COARSE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** The old name leaves before the new one comes, ms. */
const SWAP = 520;

/**
 * The floor with every piece and the page of each piece as one scene, so that one can turn into
 * the other. Every piece keeps its own address: the server sends the page for it, and moving
 * around here only changes the address. The canvases are drawn by engine/stage.ts.
 */
export function Showroom({ lang }: { lang: Lang }) {
  const t = dictionary(lang);
  const pathname = usePathname();
  const [current, setCurrent] = useState(() => indexFromPath(pathname));
  /** The piece the texts are about; follows `current` once the old texts have left. */
  const [told, setTold] = useState(current);
  const [view3d, setView3d] = useState<View3dState>("closed");
  const [drawer, setDrawer] = useState<boolean | null>(null);
  const [steel, setSteel] = useState(false);
  const [panel, setPanel] = useState(false);
  const [index, setIndex] = useState(false);
  const [content, setContent] = useState<"details" | "quote">("details");
  const touch = useSyncExternalStore(
    watchPointer,
    () => window.matchMedia(COARSE).matches,
    () => false,
  );
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const made = useRef<HTMLParagraphElement>(null);
  const scale = useRef<HTMLParagraphElement>(null);
  const photos = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  /** The piece on show, known at once; `current` follows with the next render. */
  const at = useRef(current);

  const enter = useCallback(
    (next: number) => {
      const last = at.current;
      at.current = next;
      setCurrent(next);
      setIndex(false);
      const o = OBJECTS[next];
      document.title = o ? t.objectTitle(o.name, objectKind(o, lang)) : t.homeTitle;
      if (!o) {
        setPanel(false);
        stage.current?.showFloor();
        return;
      }
      if (last < 0) setTold(next);
      stage.current?.show(next);
    },
    [lang, t],
  );

  useEffect(() => {
    if (current === told) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setTold(current), still || current < 0 ? 0 : SWAP);
    return () => clearTimeout(timer);
  }, [current, told]);

  /** Opens a piece. From the first page it is a new step in the history, so the back button leads home. */
  const open = useCallback(
    (next: number) => {
      if (next === at.current) return;
      const address = paths.object(lang, objectSlug(OBJECTS[next]));
      if (at.current < 0) window.history.pushState(null, "", address);
      else window.history.replaceState(null, "", address);
      enter(next);
    },
    [enter, lang],
  );

  const step = useCallback((delta: number) => open((at.current + delta + OBJECTS.length) % OBJECTS.length), [open]);

  const home = useCallback(() => {
    setIndex(false);
    if (at.current < 0) return;
    window.history.pushState(null, "", paths.home(lang));
    enter(-1);
  }, [enter, lang]);

  const openPanel = (next: typeof content) => {
    setContent(next);
    setPanel(true);
  };

  useEffect(() => {
    if (!host.current || !button.current || !made.current || !scale.current) return;
    const instance = new Stage(
      {
        host: host.current,
        button: button.current,
        notes: [made.current, scale.current],
        photosWidth: () => photos.current?.offsetWidth ?? 0,
      },
      OBJECTS,
      { ...t.canvas, object: t.object },
      {
        onOpen: open,
        onStep: step,
        onSteel: setSteel,
        onView3d: setView3d,
        onDrawer: setDrawer,
        onFloorTouch: () => setIndex(false),
      },
    );
    stage.current = instance;
    if (at.current < 0) instance.showFloor();
    else instance.show(at.current);
    // A scanned code leads straight to the details.
    const opening = requestAnimationFrame(() => {
      if (at.current >= 0 && window.location.hash === DETAILS_HASH) setPanel(true);
    });
    return () => {
      cancelAnimationFrame(opening);
      stage.current = null;
      instance.dispose();
    };
  }, [open, step, t]);

  useEffect(() => {
    if (stage.current) stage.current.indexOpen = index;
  }, [index]);

  useEffect(() => {
    const onPop = () => {
      const next = indexFromPath(window.location.pathname);
      if (next < 0 && window.location.pathname !== paths.home(lang)) return;
      if (next !== at.current) enter(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [enter, lang]);

  const in3d = view3d === "open";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      // An open photo has the keys to itself.
      if (e.target instanceof Element && e.target.closest("dialog")) return;
      if (e.key === "Escape") {
        if (at.current < 0) setIndex(false);
        else if (panel) setPanel(false);
        else if (in3d) stage.current?.close3d();
        else home();
        return;
      }
      const delta = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (at.current < 0 || !delta) return;
      if (e.target instanceof Element && e.target.closest("input, select, textarea")) return;
      e.preventDefault();
      step(delta);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [home, in3d, panel, step]);

  const object = current < 0 ? null : OBJECTS[current];
  const shown = object && OBJECTS[told < 0 ? current : told];
  const place = shown ? OBJECTS.indexOf(shown) : 0;
  const before = OBJECTS[(place + OBJECTS.length - 1) % OBJECTS.length];
  const after = OBJECTS[(place + 1) % OBJECTS.length];
  const other = otherLang(lang);

  return (
    <div className="co-root" data-view={object ? "object" : "list"}>
      <header className="co-head">
        <a className="co-logo" href={paths.home(lang)} aria-label={t.allLabel} onClick={(e) => stay(e, home)}>
          <Logo />
        </a>
        <nav className="co-head-side">
          <a
            className="co-par"
            href={object ? paths.object(other, objectSlug(object)) : paths.home(other)}
            hrefLang={other}
            lang={other}
            aria-label={t.otherLang}
          >
            {other.toUpperCase()}
          </a>
          {object ? (
            <a className="co-par" href={paths.home(lang)} onClick={(e) => stay(e, home)}>
              {t.all}
            </a>
          ) : (
            <button
              type="button"
              className="co-par"
              aria-expanded={index}
              aria-controls="co-index"
              onClick={() => setIndex(!index)}
            >
              {index ? t.close : t.index}
            </button>
          )}
        </nav>
      </header>
      <main>
        <div ref={host} />
        <button
          ref={button}
          type="button"
          className="co-touch"
          hidden={!object}
          aria-pressed={steel}
          aria-label={object ? `${object.name}, ${objectKind(object, lang)}. ${t.showSteel}` : undefined}
        />

        {!object && (
          <h1 className="co-sr">
            {SITE.name}. {t.canvas.sentence.join(" ")}
          </h1>
        )}
        <p ref={made} className="co-note" hidden={!!object}>
          {t.made[0]}
          <br />
          {t.made[1]}
        </p>
        <p ref={scale} className="co-note co-note-right" hidden={!!object || index}>
          {OBJECTS.length} {t.count}
          <br />
          {t.scale}
        </p>
        <aside id="co-index" className="co-index" data-cover hidden={!!object || !index}>
          <ol>
            {OBJECTS.map((o, i) => (
              <li key={o.id}>
                <a
                  href={paths.object(lang, objectSlug(o))}
                  onPointerEnter={(e) => e.pointerType !== "touch" && stage.current?.glide(i)}
                  onFocus={() => stage.current?.glide(i)}
                  onClick={(e) => stay(e, () => open(i))}
                >
                  <span>{pad2(i + 1)}</span>
                  <span>{o.name}</span>
                  <span>{objectKind(o, lang)}</span>
                </a>
              </li>
            ))}
          </ol>
          <p>
            <Link href={paths.about(lang)}>{t.about.title}</Link>
            <Link href={paths.privacy(lang)}>{t.privacy.title}</Link>
          </p>
        </aside>

        {object && <Rail lang={lang} current={current} onOpen={(i, e) => stay(e, () => open(i))} />}
        {shown && (
          <div className="co-foot" data-swap={current !== told}>
            <div className="co-label" aria-live="polite">
              <p className="co-par co-tag">
                {t.object} {pad2(place + 1)}
              </p>
              <h1>
                <span key={shown.id}>{shown.name}</span>
              </h1>
              <p className="co-facts">
                {objectKind(shown, lang)}, {objectSize(shown)}
              </p>
              <p>{objectPrice(shown, lang)}</p>
              {in3d && <p className="co-facts">{touch ? t.dragTouch : t.dragMouse}</p>}
              {view3d === "failed" && <p className="co-facts">{t.no3d}</p>}
            </div>
            <PhotoStrip key={shown.id} ref={photos} lang={lang} object={shown} />
            <div className="co-nav" inert={panel}>
              {!in3d && (
                <button type="button" className="co-par co-quote" onClick={() => openPanel("quote")}>
                  {t.quote.title}
                </button>
              )}
              {!in3d && (
                <button type="button" className="co-par co-half" onClick={() => openPanel("details")}>
                  {t.details.title}
                </button>
              )}
              {in3d && drawer !== null && (
                <button
                  type="button"
                  className="co-par co-half"
                  aria-pressed={drawer}
                  onClick={() => stage.current?.toggleDrawer()}
                >
                  {drawer ? t.closeDrawer : t.openDrawer}
                </button>
              )}
              <button
                type="button"
                className="co-par co-half"
                aria-pressed={in3d}
                aria-busy={view3d === "loading"}
                onClick={() => (in3d ? stage.current?.close3d() : stage.current?.open3d())}
              >
                {in3d ? t.close3d : t.open3d}
              </button>
              {(
                [
                  [-1, before, t.previous],
                  [1, after, t.next],
                ] as const
              ).map(([delta, piece, label]) => (
                <a
                  key={label}
                  className="co-par co-step"
                  href={paths.object(lang, objectSlug(piece))}
                  onClick={(e) => stay(e, () => step(delta))}
                >
                  {label}
                  <small>{piece.name}</small>
                </a>
              ))}
            </div>
          </div>
        )}
        {object && (
          <Panel
            lang={lang}
            open={panel}
            title={content === "quote" ? t.quote.title : object.name}
            onClose={() => setPanel(false)}
          >
            <div hidden={content !== "details"}>
              <Details key={object.id} lang={lang} object={object} onQuote={() => openPanel("quote")} />
            </div>
            {/* Stays while the details are read, so nothing typed is lost. */}
            <div hidden={content !== "quote"}>
              <QuoteForm lang={lang} piece={object.id} onPiece={(id) => open(OBJECTS.findIndex((o) => o.id === id))} />
            </div>
          </Panel>
        )}
      </main>
    </div>
  );
}
