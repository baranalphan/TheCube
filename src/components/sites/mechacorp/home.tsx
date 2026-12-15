"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Mode } from "./engine/config";
import type { ShowcaseState, World } from "./engine/world";
import { Die, Loader, Mark, SITE } from "./icons";
import { Lightbox } from "./gallery";
import { QuoteForm } from "./quote-form";
import { SpecPanel } from "./spec-panel";
import "./mecha.css";

const NEXT_MODE: Record<Mode, Mode> = { dark: "neon", neon: "light", light: "dark" };

const pad2 = (n: number) => String(n).padStart(2, "0");

export function Showroom() {
  const viewport = useRef<HTMLDivElement>(null);
  const surprise = useRef<HTMLButtonElement>(null);
  const world = useRef<World | null>(null);
  const [ratio, setRatio] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [label, setLabel] = useState("");
  const [mode, setMode] = useState<Mode>("dark");
  const [rolls, setRolls] = useState(0);
  const [showcase, setShowcase] = useState<ShowcaseState>({ open: false, finish: 0, index: 0, products: [] });
  const product = showcase.products[showcase.index] ?? null;
  const count = showcase.products.length;
  const [quote, setQuote] = useState(false);
  // The open photo belongs to one product; stepping to another closes it.
  const [openPhoto, setOpenPhoto] = useState<{ product: number; index: number } | null>(null);
  const photo = openPhoto && openPhoto.product === showcase.index ? openPhoto.index : null;
  const setPhoto = useCallback(
    (index: number | null) => setOpenPhoto(index === null ? null : { product: showcase.index, index }),
    [showcase.index],
  );
  const showcaseIndex = useRef(0);
  useEffect(() => {
    showcaseIndex.current = showcase.index;
  }, [showcase.index]);

  // Escape closes the top layer first: photo, then quote, then the inspection view.
  // Left and right step through the collection when nothing is being typed or viewed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (photo !== null) setPhoto(null);
        else if (quote) setQuote(false);
        else world.current?.closeShowcase();
        return;
      }
      if (photo !== null || quote || e.altKey || e.metaKey || e.ctrlKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [role=radiogroup]")) return;
      if (e.key === "ArrowRight") world.current?.selectProduct(showcaseIndex.current + 1);
      else if (e.key === "ArrowLeft") world.current?.selectProduct(showcaseIndex.current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo, quote, setPhoto]);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    let disposed = false;
    let instance: World | null = null;
    let lastCursor = "";
    let lastRing = "";
    let lastP = -1;
    import("./engine/world").then(({ World }) => {
      if (disposed) return;
      instance = new World(el, {
        onProgress: (r) => setRatio((prev) => Math.max(prev, r)),
        onReady: () => setReady(true),
        onLabel: setLabel,
        onError: (e) => {
          console.error(e);
          setFailed(true);
        },
        onCursor: (kind) => {
          if (kind === lastCursor) return;
          lastCursor = kind;
          const canvas = el.querySelector("canvas");
          if (!canvas) return;
          canvas.dataset.hover = String(kind === "text");
          canvas.dataset.product = String(kind === "product");
          canvas.dataset.ground = String(kind === "ground");
        },
        onShowcase: setShowcase,
        onDealRing: (state, p) => {
          const btn = surprise.current;
          if (!btn) return;
          if (state !== lastRing) {
            btn.dataset.deal = state;
            lastRing = state;
          }
          const q = Math.round(p * 1000) / 1000;
          if (q !== lastP) {
            btn.style.setProperty("--deal-p", String(q));
            lastP = q;
          }
        },
      });
      world.current = instance;
    });
    return () => {
      disposed = true;
      instance?.dispose();
      world.current = null;
    };
  }, []);

  useEffect(() => {
    world.current?.setMode(mode);
  }, [mode]);

  return (
    <main
      className="hs-root"
      data-profile="poster"
      data-mode={mode}
      data-ready={ready && !failed}
      data-showcase={showcase.open}
      data-quote={quote}
    >
      <div ref={viewport} className="hs-viewport" />
      <p className="hs-stamp hs-stamp-tl">
        <span>
          {SITE.collection} 2026 <i />
        </span>
        <span>
          {count ? `${pad2(showcase.index + 1)} / ${pad2(count)} \u00b7 ${product?.name ?? ""}` : SITE.name}
        </span>
      </p>
      <nav className="hs-stamp hs-stamp-bl hs-menu hs-index" aria-label="Collection">
        {showcase.products.map((p, i) => (
          <button
            key={p.slug}
            type="button"
            aria-current={i === showcase.index ? "true" : undefined}
            onClick={() => world.current?.selectProduct(i)}
          >
            <span>{pad2(i + 1)}</span> {p.name}
          </button>
        ))}
      </nav>
      <p className="hs-stamp hs-stamp-br">{label}</p>
      <header className="hs-chrome">
        <button
          type="button"
          className="hs-logo"
          aria-label={`Switch to ${NEXT_MODE[mode]} mode`}
          onClick={() => setMode((m) => NEXT_MODE[m])}
        >
          <Mark />
        </button>
      </header>
      <nav className="hs-dock" aria-label="Contact">
        <button
          type="button"
          className="hs-social hs-next"
          disabled={count < 2}
          aria-label={count ? `Next piece: ${showcase.products[(showcase.index + 1) % count]?.name}` : "Next piece"}
          title="Next piece (\u2192)"
          onClick={() => world.current?.selectProduct(showcase.index + 1)}
        >
          <span key={showcase.index}>{pad2(showcase.index + 1)}</span>
        </button>
        <div className="hs-cta-slot">
          <button
            type="button"
            className="hs-cta"
            aria-haspopup="dialog"
            aria-expanded={quote}
            disabled={!product}
            onClick={() => setQuote(true)}
          >
            <i />
            <span className="hs-cta-label">Request a Quote</span>
            <i />
          </button>
        </div>
        <button
          ref={surprise}
          type="button"
          className="hs-surprise"
          aria-label="Surprise me: new terrain"
          title="Surprise me"
          onClick={() => {
            world.current?.dealNext();
            setRolls((n) => n + 1);
          }}
        >
          <svg className="hs-deal-ring" viewBox="0 0 48 48" aria-hidden>
            <circle cx="24" cy="24" r="22.5" />
            <circle cx="24" cy="24" r="22.5" pathLength={1} />
          </svg>
          <Die key={rolls} rolling={rolls > 0} />
        </button>
      </nav>
      <SpecPanel
        open={showcase.open}
        finish={showcase.finish}
        product={product}
        index={showcase.index}
        count={count}
        onStep={(d) => world.current?.selectProduct(showcase.index + d)}
        onFinish={(i) => world.current?.setFinish(i)}
        onClose={() => world.current?.closeShowcase()}
        onQuote={() => setQuote(true)}
        onPhoto={setPhoto}
      />
      <QuoteForm
        open={quote}
        product={product}
        products={showcase.products}
        index={showcase.index}
        finish={showcase.finish}
        onProduct={(i) => world.current?.selectProduct(i)}
        onFinish={(i) => world.current?.setFinish(i)}
        onClose={() => setQuote(false)}
      />
      <Lightbox photos={product?.photos ?? []} index={photo} onIndex={setPhoto} />
      <Loader ratio={ratio} done={ready && !failed} failed={failed} />
    </main>
  );
}
