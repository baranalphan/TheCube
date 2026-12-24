"use client";

import { useEffect, useRef, type RefObject } from "react";
import { fromFloor, SQUARE, toFloor } from "./places";

/** Marks along each arm, mm. */
const MARKS = Array.from({ length: 24 }, (_, i) => (i - 12 + (i < 12 ? 0 : 1)) * 500);

const mm = (metres: number) => String(Math.round(metres * 100) * 10).padStart(5, " ");

/**
 * The cross of a drawing program: two rulers as long as the page that follow the mouse. In the
 * line-up they measure true lengths from the pointer, and the square of the floor below it lights
 * up with its place. Moving them only moves finished layers, nothing is drawn again.
 */
export function Rulers({ list }: { list: RefObject<HTMLElement | null> }) {
  const cross = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = cross.current;
    const root = el?.closest(".co-root");
    if (!el || !root || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    let mouse: { x: number; y: number } | null = null;

    const read = () => {
      const section = list.current;
      const tile = section?.querySelector<SVGElement>(".co-tile");
      if (!mouse || !section || section.hidden || !tile || !readout.current) return;
      const floor = tile.parentElement?.getBoundingClientRect();
      const s = tile.getBoundingClientRect().width / (SQUARE * Math.SQRT2);
      if (!floor || !s) return;
      const [x, y] = toFloor((mouse.x - floor.left - floor.width / 2) / s, (mouse.y - floor.top) / s);
      const [across, down] = fromFloor(Math.floor(x / SQUARE) * SQUARE, Math.floor(y / SQUARE) * SQUARE);
      tile.style.transform = `translate3d(${across * s}px,${down * s}px,0)`;
      readout.current.textContent = `X ${mm(x)}\nY ${mm(y)}`;
    };

    window.addEventListener(
      "pointermove",
      (e) => {
        const over = e.pointerType === "mouse" && e.target instanceof Element ? e.target : null;
        const on = !!over?.closest(".co-list, .co-touch") && !over.closest(".co-ground");
        root.toggleAttribute("data-cross", on);
        if (!on) return;
        mouse = { x: e.clientX, y: e.clientY };
        el.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
        el.classList.toggle("is-near", !!over?.closest("a"));
        read();
      },
      { signal, passive: true },
    );
    document.documentElement.addEventListener("pointerleave", () => root.removeAttribute("data-cross"), { signal });
    list.current?.addEventListener("scroll", read, { signal, passive: true });
    return () => {
      listeners.abort();
      root.removeAttribute("data-cross");
    };
  }, [list]);

  return (
    <div ref={cross} className="co-cross" aria-hidden>
      {(["x", "y"] as const).map((axis) => (
        <div key={axis} className={`co-rule co-rule-${axis}`}>
          {MARKS.map((mark) => (
            <small key={mark} style={{ [axis === "x" ? "left" : "top"]: `${50 + mark / 200}%` }}>
              {Math.abs(mark)}
            </small>
          ))}
        </div>
      ))}
      <i />
      <p ref={readout} />
    </div>
  );
}
