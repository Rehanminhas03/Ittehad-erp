import { type ReactNode, type RefObject, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface Place {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

/**
 * A suggestion list drawn over the page under its text box (above it when there is no room below), so a table or card
 * that scrolls does not cut it off. Inside a dialog it is drawn in the dialog, which sits above the page.
 */
export function FloatingList({ anchor, listRef, minWidth = 0, maxHeight = 288, children }: { anchor: RefObject<HTMLElement | null>; listRef: RefObject<HTMLUListElement | null>; minWidth?: number; maxHeight?: number; children: ReactNode }) {
  const [place, setPlace] = useState<Place | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = anchor.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const width = Math.min(Math.max(r.width, minWidth), window.innerWidth - 16);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      setPlace(below >= Math.min(maxHeight, 220) || below >= above ? { top: r.bottom + 4, left, width, maxHeight: Math.min(maxHeight, below) } : { bottom: window.innerHeight - r.top + 4, left, width, maxHeight: Math.min(maxHeight, above) });
    };
    measure();
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [anchor, minWidth, maxHeight]);
  if (!place || !anchor.current) return null;
  return createPortal(
    <ul ref={listRef} role="listbox" className="fixed z-[60] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl" style={place}>
      {children}
    </ul>,
    anchor.current.closest('dialog') ?? document.body,
  );
}
