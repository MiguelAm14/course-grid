import { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { StudentDataContext } from '../data/student-data-context';
import { buildLoginUrl } from '../lib/api';
import { formatPlanName } from '../lib/plan-names';
import { ChangePlanDialog } from './ChangePlanDialog';
import { LeaveGuestDialog } from './LeaveGuestDialog';
import { ThemeToggle } from './ThemeToggle';
import './TopBar.css';

function GuestIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="7" r="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M4.5 16c.6-3 2.7-4.5 5.5-4.5s4.9 1.5 5.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Logo (link to Inicio), theme toggle and account menu (FR-001). */
export function TopBar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const isGuest = Boolean(user?.isGuest);
  // Outside the provider (the first pick) there is no career to show or change.
  const student = useContext(StudentDataContext);
  const plan = user?.plan ? student?.plan : null;
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (menu.current && !menu.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const initial =
    user?.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('') || '?';

  return (
    <div className="cg-topbar">
      <Link to="/" className="cg-topbar__logo" aria-label="Course Grid, ir a Inicio">
        Course Grid
      </Link>

      <div className="cg-topbar__end">
        <ThemeToggle />
        <div className="cg-topbar__account" ref={menu}>
          <button
            type="button"
            className="cg-topbar__avatar"
            aria-expanded={open}
            aria-haspopup="true"
            aria-controls="cg-account-menu"
            aria-label={isGuest ? 'Cuenta de invitado' : `Cuenta de ${user?.name ?? 'alumno'}`}
            onClick={() => setOpen((value) => !value)}
          >
            {isGuest ? <GuestIcon /> : initial}
          </button>
          {open && (
            <div id="cg-account-menu" className="cg-topbar__menu">
              <p className="cg-topbar__who">
                <strong>{isGuest ? 'Invitado' : user?.name}</strong>
                <span>{isGuest ? 'Sin cuenta de Google' : user?.email}</span>
              </p>
              {plan && student && (
                <div className="cg-topbar__plan">
                  <p>
                    <span>Carrera</span>
                    <strong>{formatPlanName(plan.name, plan.code)}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setChanging(true);
                    }}
                  >
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                      <path
                        d="M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Cambiar carrera
                  </button>
                </div>
              )}
              {isGuest ? (
                <>
                  <a className="cg-topbar__google" href={buildLoginUrl()}>
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                      <path
                        d="M6 2.5H3.5v11H6M9.5 5l3 3-3 3M12.5 8H6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Entrar con Google
                  </a>
                  <button
                    type="button"
                    className="cg-topbar__leave"
                    onClick={() => {
                      setOpen(false);
                      setLeaving(true);
                    }}
                  >
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                      <path
                        d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5M7 7v4M9 7v4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Salir del modo invitado
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => void logout()}>
                  Cerrar sesión
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {leaving && <LeaveGuestDialog onClose={() => setLeaving(false)} />}
      {changing && plan && student && (
        <ChangePlanDialog
          plans={student.plans}
          currentCode={plan.code}
          onClose={() => setChanging(false)}
        />
      )}
    </div>
  );
}
