"use client";

import type { CSSProperties } from "react";
import { ArButton } from "./ar-button";
import type { ProductConfig } from "./engine/config";
import { GalleryStrip } from "./gallery";

interface SpecPanelProps {
  open: boolean;
  finish: number;
  product: ProductConfig | null;
  onFinish(index: number): void;
  onClose(): void;
  onQuote(): void;
  onPhoto(index: number): void;
  index: number;
  count: number;
  onStep(delta: number): void;
}

/** Specification sheet that slides in beside the product in the showcase close-up. */
export function SpecPanel({ open, finish, product, onFinish, onClose, onQuote, onPhoto, index, count, onStep }: SpecPanelProps) {
  if (!product) return null;
  const [length, width, height] = product.dimensions;
  const tab = open ? 0 : -1;
  return (
    <aside className="hs-spec" data-open={open} aria-hidden={!open} inert={!open} aria-label={`${product.name} specifications`}>
      <header className="hs-spec-head">
        <p className="hs-spec-kicker">
          {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")} · {product.designer} · {product.year}
        </p>
        <h2 className="hs-spec-title">{product.name}</h2>
        <div className="hs-spec-tools">
          {count > 1 && (
            <>
              <button type="button" className="hs-spec-close" onClick={() => onStep(-1)} aria-label="Previous piece" tabIndex={tab}>
                ←
              </button>
              <button type="button" className="hs-spec-close" onClick={() => onStep(1)} aria-label="Next piece" tabIndex={tab}>
                →
              </button>
            </>
          )}
          <button type="button" className="hs-spec-close" onClick={onClose} aria-label="Close" tabIndex={tab}>
            <span aria-hidden>×</span> ESC
          </button>
        </div>
      </header>
      <p className="hs-spec-desc">{product.description}</p>
      <dl className="hs-spec-list">
        <div>
          <dt>Dimensions</dt>
          <dd>
            {length} × {width} × {height} cm
          </dd>
        </div>
        {product.specs.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
      <ol className="hs-spec-points">
        {product.hotspots.map((h, i) => (
          <li key={h.label}>
            <span>{String(i + 1).padStart(2, "0")}</span>
            {h.label}
          </li>
        ))}
      </ol>
      <div className="hs-spec-finish">
        <p>
          Finish <span>· {product.finishes[finish]?.name}</span>
        </p>
        <div role="radiogroup" aria-label="Finish">
          {product.finishes.map((f, i) => (
            <button
              key={f.name}
              type="button"
              role="radio"
              aria-checked={i === finish}
              aria-label={f.name}
              title={f.name}
              tabIndex={tab}
              style={{ "--swatch": f.colors.top ?? "#888888" } as CSSProperties}
              onClick={() => onFinish(i)}
            />
          ))}
        </div>
      </div>
      <GalleryStrip photos={product.photos} tabIndex={tab} onOpen={onPhoto} />
      <div className="hs-spec-actions">
        <button type="button" className="hs-q-submit" tabIndex={tab} onClick={onQuote}>
          Request a quote <span aria-hidden>→</span>
        </button>
        <ArButton product={product} tabIndex={tab} />
      </div>
      <p className="hs-spec-hint">Drag to turn · scroll to zoom · ← → next piece</p>
    </aside>
  );
}
