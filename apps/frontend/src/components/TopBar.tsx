import { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { StudentDataContext } from '../data/student-data-context';
import { formatPlanName } from '../lib/plan-names';
import { ChangePlanDialog } from './ChangePlanDialog';
import { ThemeToggle } from './ThemeToggle';
import './TopBar.css';

/** Logo (link to Inicio), theme toggle and account menu (FR-001). */
export function TopBar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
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
            aria-label={`Cuenta de ${user?.name ?? 'alumno'}`}
            onClick={() => setOpen((value) => !value)}
          >
            {initial}
          </button>
          {open && (
            <div id="cg-account-menu" className="cg-topbar__menu">
              <p className="cg-topbar__who">
                <strong>{user?.name}</strong>
                <span>{user?.email}</span>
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
              <button type="button" onClick={() => void logout()}>
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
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
