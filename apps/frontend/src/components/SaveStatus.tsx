import './SaveStatus.css';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface SaveStatusProps {
  status: SaveState;
  /** What was not saved and how to retry; shown when `status` is `error`. */
  errorMessage?: string | null;
}

/** Autosave feedback: «Guardando…», «Cambios guardados» or the error (FR-007). */
export function SaveStatus({ status, errorMessage }: SaveStatusProps) {
  const text =
    status === 'saving'
      ? 'Guardando…'
      : status === 'saved'
        ? 'Cambios guardados'
        : status === 'error'
          ? (errorMessage ?? 'No se guardaron los cambios. Inténtalo de nuevo.')
          : '';

  return (
    <p className={`cg-save-status cg-save-status--${status}`} role="status">
      {status === 'saved' && (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path
            d="M3 8.5l3 3 7-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {text}
    </p>
  );
}
