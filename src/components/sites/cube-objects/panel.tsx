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

  // Focus moves into the panel and back to where it came from.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <aside ref={panel} className="co-panel" data-open={open} inert={!open} role="dialog" aria-labelledby={id} tabIndex={-1}>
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
