/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { DETAILS_HASH } from "./ar-button";
import { Details } from "./details";
import { Stage, type StageEvents } from "./engine/stage";
import type { Point } from "./engine/util";
import { dictionary, otherLang, paths, type Lang } from "./i18n";
import { Lineup } from "./lineup";
import { indexFromPath, objectName, objectSize, OBJECTS } from "./objects";
import { Panel } from "./panel";
import { QuoteForm } from "./quote-form";
import { Rulers } from "./rulers";
import { SITE } from "./site";
import "./cube.css";

type View3dState = Parameters<StageEvents["onView3d"]>[0];

const pad2 = (n: number) => String(n).padStart(2, "0");

/** True for a click that should stay on this page rather than open a new tab. */
const isPlain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

const COARSE = "(pointer: coarse)";
const watchPointer = (onChange: () => void) => {
  const query = window.matchMedia(COARSE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/**
 * The line-up and the page of each piece as one scene, so the prism can carry a piece from one
 * to the other. Every piece keeps its own address: the server sends the page for it, and moving
 * around here only changes the address.
 */
export function Showroom({ lang }: { lang: Lang }) {
  const t = dictionary(lang);
  const pathname = usePathname();
  const [current, setCurrent] = useState(() => indexFromPath(pathname));
  const [view3d, setView3d] = useState<View3dState>("closed");
  const [person, setPerson] = useState(false);
  const [whole, setWhole] = useState(false);
  const [panel, setPanel] = useState(false);
  const [index, setIndex] = useState(false);
  const [content, setContent] = useState<"details" | "quote">("details");
  const touch = useSyncExternalStore(
    watchPointer,
    () => window.matchMedia(COARSE).matches,
    () => false,
  );
  const scene = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  /** The piece on show, known at once; `current` follows with the next render. */
  const at = useRef(current);
  /** The piece the visitor comes back from. */
  const from = useRef(-1);

  const enter = useCallback(
    (index: number, origin?: Point[]) => {
      const last = at.current;
      at.current = index;
      from.current = last;
      setCurrent(index);
      setIndex(false);
      document.title = index < 0 ? t.homeTitle : `${objectName(OBJECTS[index], lang)} | ${SITE.name}`;
      if (index >= 0) {
        stage.current?.show(index, origin);
        return;
      }
      setPanel(false);
      stage.current?.leave();
      requestAnimationFrame(() =>
        list.current?.querySelector<HTMLElement>(`[data-index="${last}"]`)?.focus({ preventScroll: true }),
      );
    },
    [lang, t],
  );

  const openPanel = (next: typeof content) => {
    setContent(next);
    setPanel(true);
  };

  const home = useCallback(() => {
    if (at.current < 0) return;
    window.history.pushState(null, "", paths.home(lang));
    enter(-1);
  }, [enter, lang]);

  /** Previous and next replace the address, so the back button leads to the line-up. */
  const step = useCallback(
    (delta: number) => {
      const index = (at.current + delta + OBJECTS.length) % OBJECTS.length;
      window.history.replaceState(null, "", paths.object(lang, OBJECTS[index].id));
      enter(index);
    },
    [enter, lang],
  );

  useEffect(() => {
    if (!scene.current || !button.current) return;
    const instance = new Stage(scene.current, button.current, OBJECTS, {
      onStep: step,
      onWhole: setWhole,
      onView3d: setView3d,
    });
    stage.current = instance;
    if (at.current >= 0) instance.show(at.current);
    // A scanned code leads straight to the details.
    const opening = requestAnimationFrame(() => {
      if (at.current >= 0 && window.location.hash === DETAILS_HASH) setPanel(true);
    });
    return () => {
      cancelAnimationFrame(opening);
      stage.current = null;
      instance.dispose();
    };
  }, [step]);

  useEffect(() => {
    const onPop = () => {
      const index = indexFromPath(window.location.pathname);
      if (index < 0 && window.location.pathname !== paths.home(lang)) return;
      if (index !== at.current) enter(index);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [enter, lang]);

  useEffect(() => {
    if (stage.current) stage.current.panel = panel;
  }, [panel]);

  const in3d = view3d === "open" || view3d === "loading";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && at.current < 0) setIndex(false);
      if (at.current < 0 || e.altKey || e.metaKey || e.ctrlKey) return;
      // An open photo has the keys to itself.
      if (e.target instanceof Element && e.target.closest("dialog")) return;
      if (e.key === "Escape") {
        if (panel) setPanel(false);
        else if (in3d) stage.current?.close3d();
        else home();
        return;
      }
      const delta = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!delta || (e.target instanceof Element && e.target.closest("input, select, textarea"))) return;
      e.preventDefault();
      step(delta);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [home, in3d, panel, step]);

  const object = current < 0 ? null : OBJECTS[current];
  const before = OBJECTS[(current + OBJECTS.length - 1) % OBJECTS.length];
  const after = OBJECTS[(current + 1) % OBJECTS.length];
  const other = otherLang(lang);

  return (
    <div className="co-root" data-view={object ? "object" : "list"} data-panel={panel}>
      <header className="co-head">
        <a
          className="co-logo"
          href={paths.home(lang)}
          aria-label={t.allLabel}
          onClick={(e) => {
            if (!isPlain(e)) return;
            e.preventDefault();
            home();
          }}
        >
          <img src={SITE.logo} alt="" width={900} height={86} />
        </a>
        <nav className="co-head-side">
          <a
            className="co-par"
            href={object ? paths.object(other, object.id) : paths.home(other)}
            hrefLang={other}
            lang={other}
            aria-label={t.otherLang}
          >
            {other.toUpperCase()}
          </a>
          {!object && (
            <Link className="co-par co-wide" href={paths.about(lang)}>
              {t.about.title}
            </Link>
          )}
          {!object && (
            <button type="button" className="co-par" aria-expanded={index} onClick={() => setIndex(!index)}>
              {t.index}
            </button>
          )}
          {object && (
            <button type="button" className="co-par co-wide" onClick={() => openPanel("quote")}>
              {t.quote.title}
            </button>
          )}
          {object && (
            <a
              className="co-par"
              href={paths.home(lang)}
              onClick={(e) => {
                if (!isPlain(e)) return;
                e.preventDefault();
                home();
              }}
            >
              {t.all}
            </a>
          )}
        </nav>
      </header>
      <main>
        <div ref={scene} className="co-scene" aria-hidden />
        <button
          ref={button}
          type="button"
          className="co-touch"
          hidden={!object}
          aria-pressed={whole}
          aria-label={object ? `${objectName(object, lang)}. ${t.showPhoto}` : undefined}
        />
        {object && (
          <div className="co-foot">
            <div className="co-label" aria-live="polite">
              <p className="co-par co-tag">
                {t.object} {pad2(current + 1)}
              </p>
              <h1>{objectName(object, lang)}</h1>
              <p className="co-facts">{objectSize(object)}</p>
              {in3d && <p className="co-facts">{touch ? t.dragTouch : t.dragMouse}</p>}
              {view3d === "failed" && <p className="co-facts">{t.no3d}</p>}
            </div>
            <button type="button" className="co-par co-narrow" onClick={() => openPanel("quote")}>
              {t.quote.title}
            </button>
            <div className="co-nav">
              {!in3d && (
                <button type="button" className="co-par" onClick={() => openPanel("details")}>
                  {t.details.title}
                </button>
              )}
              {in3d && (
                <button
                  type="button"
                  className="co-par"
                  aria-pressed={person}
                  onClick={() => {
                    setPerson(!person);
                    if (stage.current) stage.current.person = !person;
                  }}
                >
                  {person ? t.hidePerson : t.showPerson}
                </button>
              )}
              <button
                type="button"
                className="co-par"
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
                  href={paths.object(lang, piece.id)}
                  onClick={(e) => {
                    if (!isPlain(e)) return;
                    e.preventDefault();
                    step(delta);
                  }}
                >
                  {label}
                  <small>{objectName(piece, lang)}</small>
                </a>
              ))}
            </div>
          </div>
        )}
        <Lineup
          ref={list}
          lang={lang}
          hidden={!!object}
          from={from}
          index={index}
          onCloseIndex={() => setIndex(false)}
          onOpen={(piece, origin, e) => {
            if (!isPlain(e)) return;
            e.preventDefault();
            window.history.pushState(null, "", paths.object(lang, OBJECTS[piece].id));
            enter(piece, origin);
          }}
        />
        <Rulers />
        {object && (
          <Panel
            lang={lang}
            open={panel}
            title={content === "quote" ? t.quote.title : objectName(object, lang)}
            onClose={() => setPanel(false)}
          >
            <div hidden={content !== "details"}>
              <Details key={object.id} lang={lang} object={object} onQuote={() => openPanel("quote")} />
            </div>
            {/* Stays while the details are read, so nothing typed is lost. */}
            <div hidden={content !== "quote"}>
              <QuoteForm
                lang={lang}
                piece={object.id}
                onPiece={(id) => step(OBJECTS.findIndex((o) => o.id === id) - at.current)}
              />
            </div>
          </Panel>
        )}
      </main>
    </div>
  );
}
