import { type ReactNode, useEffect, useRef } from 'react';

export interface DialogProps {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** 'lg' for forms with two columns, 'xl' for document previews, 'full' for reports that fill the screen. Default 'md'. */
  size?: 'md' | 'lg' | 'xl' | 'full';
  /** Little padding above and below (a report that fills the screen). */
  tight?: boolean;
}

const WIDTHS = { md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', full: 'max-w-none' };

/** Native <dialog> modal: focus trapping and Escape handling come from the browser. */
export function Dialog({ open, title, onClose, children, footer, size = 'md', tight = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] ${WIDTHS[size]} rounded-2xl p-0 shadow-2xl ring-1 ring-slate-900/5 backdrop:bg-slate-900/40 backdrop:backdrop-blur-[2px]`}
      // Full screen: nearly the whole window, with the content scrolling inside it.
      style={size === 'full' ? { width: 'calc(100vw - 24px)', height: 'calc(100vh - 24px)', maxWidth: 'none', maxHeight: 'none' } : undefined}
    >
      {open && (
        <div style={size === 'full' ? { display: 'flex', flexDirection: 'column', height: '100%' } : undefined}>
          <div className={tight ? 'border-b border-slate-100 px-4 py-2' : 'border-b border-slate-100 px-5 py-4'}>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          </div>
          <div className={tight ? 'px-3 py-1' : 'px-5 py-4'} style={size === 'full' ? { flex: 1, minHeight: 0, overflow: 'auto' } : undefined}>
            {children}
          </div>
          {footer && <div className={tight ? 'flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2 rounded-b-2xl' : 'flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 rounded-b-2xl'}>{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
