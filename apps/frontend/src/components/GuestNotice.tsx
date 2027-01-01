import { buildLoginUrl } from '../lib/api';
import './GuestNotice.css';

/**
 * Quiet notice for a guest at the top of the sheet (spec 011, FR-007). It
 * invites them to sign in with Google and never mentions deadlines or losing
 * anything (FR-008a). Closing it lasts until the next visit.
 */
export function GuestNotice({ onClose }: { onClose: () => void }) {
  return (
    <section className="cg-guest-notice" aria-label="Modo invitado">
      <svg className="cg-guest-notice__icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
        <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 9v5M10 6v.9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
      <p className="cg-guest-notice__text">
        <strong>Estás usando Course Grid como invitado.</strong> Entra con
        Google para guardar lo que llevas en tu cuenta y verlo desde cualquier
        dispositivo.
      </p>
      <a className="cg-button cg-button--primary cg-guest-notice__action" href={buildLoginUrl()}>
        Entrar con Google
      </a>
      <button type="button" className="cg-guest-notice__close" aria-label="Cerrar aviso" onClick={onClose}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </section>
  );
}
