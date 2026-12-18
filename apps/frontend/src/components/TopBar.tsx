import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { ThemeToggle } from './ThemeToggle';
import './TopBar.css';

/** Logo (link to Inicio), theme toggle and account menu (FR-001). */
export function TopBar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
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
      .trim()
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
              <Link to="/profile" onClick={() => setOpen(false)}>
                Mi perfil
              </Link>
              <button type="button" onClick={() => void logout()}>
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
