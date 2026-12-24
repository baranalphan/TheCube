"use client";

import { useEffect, useRef } from "react";

/**
 * The cross of a drawing program beside a single piece: two rulers as long as the page that follow
 * the mouse. Moving them only moves finished layers, nothing is drawn again. The first page has a
 * crosshair of its own (engine/field.ts).
 */
export function Rulers() {
  const cross = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = cross.current;
    const root = el?.closest(".co-root");
    if (!el || !root || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener(
      "pointermove",
      (e) => {
        const on = e.pointerType === "mouse" && e.target instanceof Element && !!e.target.closest(".co-touch");
        root.toggleAttribute("data-cross", on);
        if (on) el.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
      },
      { signal, passive: true },
    );
    document.documentElement.addEventListener("pointerleave", () => root.removeAttribute("data-cross"), { signal });
    return () => {
      listeners.abort();
      root.removeAttribute("data-cross");
    };
  }, []);

  return (
    <div ref={cross} className="co-cross" aria-hidden>
      <div className="co-rule co-rule-x" />
      <div className="co-rule co-rule-y" />
      <i />
    </div>
  );
}
