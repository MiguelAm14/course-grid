import { createContext, useContext } from 'react';

export interface ToastOptions {
  message: string;
  /** Extra action such as «Ver en Guardados». */
  action?: { label: string; onClick: () => void };
  /** Reverts the change; shows a «Deshacer» button when present. */
  undo?: () => void | Promise<void>;
  /** Commits the pending change when the toast goes away without undo. */
  onExpire?: () => void | Promise<void>;
  durationMs?: number;
  tone?: 'info' | 'error';
}

export interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
  dismiss: () => void;
}

export const ToastContext = createContext<ToastContextValue | undefined>(
  undefined,
);

/** Shows non-blocking notices. Must be used inside `ToastProvider`. */
export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);

  if (!value) {
    throw new Error('useToast must be used within a ToastProvider.');
  }

  return value;
}
