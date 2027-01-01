import { useEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import './BottomSheet.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface BottomSheetProps {
  /** Id of the heading inside that names the dialog. */
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
  /** Pinned under the scrolling content, such as «Ver las 12 opciones». */
  footer?: ReactNode;
  /** A centred window instead of a sheet from the bottom, for wide screens. */
  modal?: boolean;
  /** With `modal`, a narrower window for short confirmations. */
  narrow?: boolean;
}

/**
 * A modal sheet that rises from the bottom on phones. Focus stays inside while
 * it is open, Escape or the backdrop close it, and focus goes back to the
 * control that opened it.
 */
export function BottomSheet({ labelledBy, onClose, children, footer, modal = false, narrow = false }: BottomSheetProps) {
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    return () => {
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key !== 'Tab' || !sheet.current) {
      return;
    }

    const items = [...sheet.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <div className={`cg-sheet-dialog${modal ? ' cg-sheet-dialog--modal' : ''}${narrow ? ' cg-sheet-dialog--narrow' : ''}`}>
      <div className="cg-sheet-dialog__backdrop" aria-hidden="true" onClick={onClose} />
      <div
        ref={sheet}
        className="cg-sheet-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onKeyDown={onKeyDown}
      >
        <span className="cg-sheet-dialog__grip" aria-hidden="true" />
        <div className="cg-sheet-dialog__content">{children}</div>
        {footer && <div className="cg-sheet-dialog__footer">{footer}</div>}
      </div>
    </div>
  );
}
