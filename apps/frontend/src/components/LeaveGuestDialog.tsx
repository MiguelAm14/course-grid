import { useState } from 'react';
import { useAuth } from '../auth/auth-context';
import { buildLoginUrl } from '../lib/api';
import { useMediaQuery } from '../lib/use-narrow';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import './LeaveGuestDialog.css';

/**
 * Asks before leaving guest mode, which deletes everything the guest did
 * (spec 011, US4). The one screen besides the privacy notice that may say so
 * (FR-008a). A modal window from 640 px, a bottom sheet below.
 */
export function LeaveGuestDialog({ onClose }: { onClose: () => void }) {
  const { leaveGuest } = useAuth();
  const wide = useMediaQuery('(min-width: 640px)');
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState(false);

  async function confirm() {
    setLeaving(true);
    setError(false);

    try {
      await leaveGuest();
    } catch {
      setError(true);
      setLeaving(false);
    }
  }

  return (
    <BottomSheet
      labelledBy="leave-guest-title"
      onClose={onClose}
      modal={wide}
      narrow
      footer={
        <div className="cg-leave-guest__actions">
          <Button variant="secondary" onClick={onClose} disabled={leaving}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={() => void confirm()} disabled={leaving}>
            Borrar y salir
          </Button>
          <a className="cg-button cg-button--primary" href={buildLoginUrl()}>
            Entrar con Google
          </a>
        </div>
      }
    >
      <div className="cg-leave-guest__head">
        <h2 id="leave-guest-title">¿Salir del modo invitado?</h2>
        <button type="button" className="cg-leave-guest__close" aria-label="Cerrar" onClick={onClose}>
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <p className="cg-leave-guest__note">
        Si sales, se borra lo que hiciste como invitado: tu avance, tus
        materias y tu horario guardado. Para conservarlo, entra con Google.
      </p>
      {error && (
        <p role="alert" className="cg-leave-guest__error">
          No pudimos salir del modo invitado. Inténtalo de nuevo.
        </p>
      )}
    </BottomSheet>
  );
}
