/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from "react";
import { dictionary, type Lang } from "./i18n";
import { viewName, type ObjectRecord } from "./objects";
import { photo, photoStandIn } from "./photos";

export interface PhotoViewerHandle {
  /** from: where the photo grows out of. */
  open(n: number, from: DOMRect): void;
}

interface PhotoViewerProps {
  ref: Ref<PhotoViewerHandle>;
  lang: Lang;
  object: ObjectRecord;
  label: string;
}

const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The studio photos, full size, in the dark they were made in. */
export function PhotoViewer({ ref, lang, object: o, label }: PhotoViewerProps) {
  const t = dictionary(lang);
  const dialog = useRef<HTMLDialogElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const grow = useRef<DOMRect | null>(null);
  const down = useRef<number | null>(null);
  const [n, setN] = useState<number | null>(null);
  const sizes = `min(100vw, calc(100dvh * ${o.ar}))`;
  const step = (delta: number) => setN((now) => ((now ?? 0) + delta + o.shots) % o.shots);

  useImperativeHandle(ref, () => ({
    open(view, from) {
      grow.current = from;
      setN(view);
    },
  }));

  useEffect(() => {
    const image = picture.current;
    if (n === null || !image || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    // The neighbours load ahead.
    for (const delta of [1, o.shots - 1]) {
      const next = new Image();
      const { src, srcSet } = photo(o, (n + delta) % o.shots);
      next.sizes = sizes;
      next.srcset = srcSet;
      next.src = src;
    }
    if (isStill()) return;
    const from = grow.current;
    grow.current = null;
    if (!from) {
      image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
      return;
    }
    const to = image.getBoundingClientRect();
    const x = from.x + from.width / 2 - to.x - to.width / 2;
    const y = from.y + from.height / 2 - to.y - to.height / 2;
    const scale = Math.max(from.width / to.width, from.height / to.height);
    image.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: "none" }], {
      duration: 900,
      easing: "cubic-bezier(.16, 1, .3, 1)",
    });
  }, [n, o, sizes]);

  const close = () => {
    const element = dialog.current;
    if (!element) return;
    if (isStill()) {
      element.close();
      return;
    }
    element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 }).onfinish = () => element.close();
  };

  return (
    <dialog
      ref={dialog}
      className="co-viewer"
      aria-label={`${label}, ${t.photos}`}
      onClose={() => setN(null)}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        const delta = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (delta) step(delta);
      }}
      onPointerDown={(e) => (down.current = e.clientX)}
      onPointerUp={(e) => {
        const from = down.current;
        down.current = null;
        if (from === null || (e.target as Element).closest("button")) return;
        const x = e.clientX - from;
        if (Math.abs(x) > 45) step(x < 0 ? 1 : -1);
        else if (e.pointerType !== "touch") step(e.clientX < window.innerWidth / 2 ? -1 : 1);
      }}
    >
      {n !== null && (
        <img
          key={n}
          ref={picture}
          {...photo(o, n)}
          sizes={sizes}
          style={{ "--r": o.ar, backgroundImage: photoStandIn(o, n) } as CSSProperties}
          alt={`${label}, ${viewName(o, n, lang)}`}
          draggable={false}
        />
      )}
      <div className="co-viewer-foot">
        <p aria-live="polite">
          {n !== null && `${o.name}, ${viewName(o, n, lang).toLocaleLowerCase(lang)}, ${n + 1} / ${o.shots}`}
        </p>
        <div className="co-nav">
          <button type="button" className="co-par" onClick={() => step(-1)}>
            {t.previous}
          </button>
          <button type="button" className="co-par" onClick={() => step(1)}>
            {t.next}
          </button>
          <button type="button" className="co-par" onClick={close}>
            {t.close}
          </button>
        </div>
      </div>
    </dialog>
  );
}
