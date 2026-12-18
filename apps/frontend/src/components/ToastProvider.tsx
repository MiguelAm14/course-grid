import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ToastContext } from './toast-context';
import type { ToastOptions } from './toast-context';
import './ToastProvider.css';

/** Default undo window: 6 s, above the 5 s required by SC-007. */
export const TOAST_DURATION_MS = 6000;

interface ActiveToast extends ToastOptions {
  id: number;
}

/**
 * Non-blocking notices with an optional «Deshacer» (FR-008, FR-039).
 *
 * A toast's `onExpire` commits its pending change. It runs when the toast
 * times out, is closed, is replaced by another toast, its extra action is used
 * or the page is hidden. «Deshacer» runs `undo` instead.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const current = useRef<ActiveToast | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const nextId = useRef(1);

  const clearTimer = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  };

  const finish = useCallback((commit: boolean) => {
    const active = current.current;
    clearTimer();
    current.current = null;
    setToast(null);

    if (active && commit) {
      void active.onExpire?.();
    }
  }, []);

  const startTimer = useCallback(
    (duration: number) => {
      clearTimer();
      timer.current = window.setTimeout(() => finish(true), duration);
    },
    [finish],
  );

  const showToast = useCallback(
    (options: ToastOptions) => {
      if (current.current) {
        finish(true);
      }

      const next = { ...options, id: nextId.current };
      nextId.current += 1;
      current.current = next;
      setToast(next);
      startTimer(options.durationMs ?? TOAST_DURATION_MS);
    },
    [finish, startTimer],
  );

  const dismiss = useCallback(() => finish(true), [finish]);

  useEffect(() => {
    const onPageHide = () => {
      if (current.current) {
        finish(true);
      }
    };

    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      clearTimer();
    };
  }, [finish]);

  const value = useMemo(() => ({ showToast, dismiss }), [showToast, dismiss]);

  const pause = () => clearTimer();
  const resume = () => {
    if (current.current) {
      startTimer(current.current.durationMs ?? TOAST_DURATION_MS);
    }
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="cg-toast-region" role="status" aria-live="polite">
        {toast && (
          <div
            key={toast.id}
            className={`cg-toast${toast.tone === 'error' ? ' cg-toast--error' : ''}`}
            onMouseEnter={pause}
            onMouseLeave={resume}
            onFocus={pause}
            onBlur={resume}
          >
            <p className="cg-toast__message">{toast.message}</p>
            <div className="cg-toast__actions">
              {toast.action && (
                <button
                  type="button"
                  className="cg-toast__button"
                  onClick={() => {
                    toast.action?.onClick();
                    finish(true);
                  }}
                >
                  {toast.action.label}
                </button>
              )}
              {toast.undo && (
                <button
                  type="button"
                  className="cg-toast__button cg-toast__button--strong"
                  onClick={() => {
                    const undo = toast.undo;
                    finish(false);
                    void undo?.();
                  }}
                >
                  Deshacer
                </button>
              )}
              <button
                type="button"
                className="cg-toast__close"
                aria-label="Cerrar aviso"
                onClick={dismiss}
              >
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path
                    d="M4 4l8 8M12 4l-8 8"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
