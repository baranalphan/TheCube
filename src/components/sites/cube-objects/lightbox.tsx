/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef } from "react";
import { dictionary, type Lang } from "./i18n";
import type { Photo } from "./photos";

interface LightboxProps {
  lang: Lang;
  title: string;
  photos: Photo[];
  index: number;
  onIndex(index: number): void;
  onClose(): void;
}

/** One photo on the whole page. The browser's own dialog keeps the focus inside and closes on Escape. */
export function Lightbox({ lang, title, photos, index, onIndex, onClose }: LightboxProps) {
  const t = dictionary(lang);
  const dialog = useRef<HTMLDialogElement>(null);
  const down = useRef(0);
  const photo = photos[index];
  const step = (delta: number) => onIndex((index + delta + photos.length) % photos.length);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="co-lightbox"
      aria-label={`${title}, ${t.details.photos}`}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowLeft") step(-1);
      }}
      onPointerDown={(e) => (down.current = e.clientX)}
      onPointerUp={(e) => {
        const x = e.clientX - down.current;
        if (e.pointerType === "touch" && Math.abs(x) > 50) step(x < 0 ? 1 : -1);
      }}
    >
      <img key={photo.src} src={photo.src} alt={photo.alt[lang]} width={photo.width} height={photo.height} draggable={false} />
      <div className="co-lightbox-foot">
        <p aria-live="polite">
          {index + 1} / {photos.length}
          <br />
          {photo.alt[lang]}
        </p>
        <div className="co-nav">
          <button type="button" className="co-par" onClick={() => step(-1)}>
            {t.previous}
          </button>
          <button type="button" className="co-par" onClick={() => step(1)}>
            {t.next}
          </button>
          <button type="button" className="co-par" onClick={() => dialog.current?.close()}>
            {t.close}
          </button>
        </div>
      </div>
    </dialog>
  );
}
