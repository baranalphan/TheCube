"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { dictionary, type Lang } from "./i18n";

interface PanelProps {
  lang: Lang;
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
}

/** A sheet at the right of the scene; on a phone it takes the whole page. */
export function Panel({ lang, open, title, onClose, children }: PanelProps) {
  const id = useId();
  const panel = useRef<HTMLElement>(null);

  // Focus moves into the panel, and back to where it came from when it closes.
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    return () => {
      if (opener.current instanceof HTMLElement && opener.current.isConnected)
        opener.current.focus({ preventScroll: true });
    };
  }, [open]);

  // New content starts at its top.
  useEffect(() => {
    if (!open || !panel.current) return;
    panel.current.scrollTop = 0;
    panel.current.focus({ preventScroll: true });
  }, [open, title]);

  return (
    <aside
      ref={panel}
      className="co-panel"
      data-cover
      data-open={open}
      inert={!open}
      role="dialog"
      aria-labelledby={id}
      tabIndex={-1}
    >
      <div className="co-panel-head">
        <h2 id={id}>{title}</h2>
        <button type="button" className="co-par" onClick={onClose}>
          {dictionary(lang).close}
        </button>
      </div>
      {children}
    </aside>
  );
}
