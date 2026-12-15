"use client";

import { useEffect, useRef } from "react";
import { asset, type ProductPhoto } from "./engine/config";

interface GalleryStripProps {
  photos: ProductPhoto[];
  tabIndex: number;
  onOpen(index: number): void;
}

/** Thumbnail strip in the spec sheet. */
export function GalleryStrip({ photos, tabIndex, onOpen }: GalleryStripProps) {
  if (!photos.length) return null;
  return (
    <div className="hs-gal">
      <p>
        Photographs <span>· {String(photos.length).padStart(2, "0")}</span>
      </p>
      <ul>
        {photos.map((p, i) => (
          <li key={p.src}>
            <button type="button" tabIndex={tabIndex} onClick={() => onOpen(i)} aria-label={`Open photo ${i + 1}: ${p.alt}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={asset(p.thumb)} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface LightboxProps {
  photos: ProductPhoto[];
  index: number | null;
  onIndex(index: number | null): void;
}

/** Full-screen photo viewer with the HUD's corner brackets and a frame counter. */
export function Lightbox({ photos, index, onIndex }: LightboxProps) {
  const close = useRef<HTMLButtonElement>(null);
  const open = index !== null && !!photos[index];

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onIndex(((index ?? 0) + 1) % photos.length);
      else if (e.key === "ArrowLeft") onIndex(((index ?? 0) - 1 + photos.length) % photos.length);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open, index, photos.length, onIndex]);

  if (!open || index === null) return null;
  const p = photos[index];
  const n = (i: number) => String(i).padStart(2, "0");
  return (
    <div className="hs-lightbox" role="dialog" aria-modal aria-label="Photographs" onClick={() => onIndex(null)}>
      <figure onClick={(e) => e.stopPropagation()}>
        <span className="hs-lb-c hs-lb-tl" />
        <span className="hs-lb-c hs-lb-tr" />
        <span className="hs-lb-c hs-lb-bl" />
        <span className="hs-lb-c hs-lb-br" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={p.src} src={asset(p.src)} alt={p.alt} width={p.width} height={p.height} />
        <figcaption>
          <span>
            {n(index + 1)} / {n(photos.length)}
          </span>
          {p.alt}
        </figcaption>
      </figure>
      <nav onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => onIndex((index - 1 + photos.length) % photos.length)} aria-label="Previous photo">
          ←
        </button>
        <button type="button" onClick={() => onIndex((index + 1) % photos.length)} aria-label="Next photo">
          →
        </button>
        <button ref={close} type="button" onClick={() => onIndex(null)} aria-label="Close">
          × ESC
        </button>
      </nav>
    </div>
  );
}
