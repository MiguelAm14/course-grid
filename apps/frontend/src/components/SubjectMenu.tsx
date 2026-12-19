import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, KeyboardEvent } from 'react';
import { formatPersonName } from '../lib/schedule-view';
import './SubjectMenu.css';

const MENU_HEIGHT = 300;
const ITEMS = '[role^="menuitem"]';

export interface SubjectMenuProps {
  materia: string;
  seccion: string;
  profesor: string;
  pinned: boolean;
  overlap: boolean;
  onPin: () => void;
  onUnpin: () => void;
  /** Absent when the professor cannot be excluded from here. */
  onExclude?: () => void;
  onDrop: () => void;
  onToggleOverlap: (checked: boolean) => void;
}

/**
 * The «···» menu of a subject in the option being viewed (FR-031): pin its
 * group, exclude its professor, drop it for now or allow overlap in its extra
 * hour. Overlap starts unchecked: it is always the student's choice (FR-018).
 */
export function SubjectMenu({
  materia,
  seccion,
  profesor,
  pinned,
  overlap,
  onPin,
  onUnpin,
  onExclude,
  onDrop,
  onToggleOverlap,
}: SubjectMenuProps) {
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  /** Page y of the trigger's top when the menu opens upwards. */
  const aboveAt = useRef<number | null>(null);
  const menuId = useId();
  const open = position !== null;

  // Opening upwards, the menu ends just above its button, at its real height.
  useLayoutEffect(() => {
    if (open && menu.current && aboveAt.current !== null) {
      menu.current.style.top = `${Math.max(aboveAt.current - menu.current.offsetHeight - 4, 8)}px`;
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    menu.current?.querySelector<HTMLElement>(ITEMS)?.focus({ preventScroll: true });

    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;

      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) {
        setPosition(null);
      }
    };
    const onResize = () => setPosition(null);

    document.addEventListener('mousedown', onPointer);
    window.addEventListener('resize', onResize);

    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  function toggle(): void {
    if (open || !trigger.current) {
      setPosition(null);
      return;
    }

    // Placed on the page, not in the table, so its scroll box never clips it.
    const rect = trigger.current.getBoundingClientRect();
    const page = document.documentElement;
    const right = Math.max(page.clientWidth - rect.right - window.scrollX, 8);
    const below = rect.bottom + MENU_HEIGHT <= window.innerHeight;

    aboveAt.current = below ? null : rect.top + window.scrollY;
    setPosition(
      below
        ? { top: rect.bottom + window.scrollY + 4, right }
        : { top: Math.max(rect.top + window.scrollY - MENU_HEIGHT - 4, 8), right },
    );
  }

  function close(): void {
    setPosition(null);
    trigger.current?.focus();
  }

  function run(action: () => void): void {
    close();
    action();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      // The menu lives at the end of the page: Tab goes back to its button.
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="cg-subject-menu__trigger"
        aria-label={`Acciones para ${materia}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={toggle}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="4.5" cy="10" r="1.7" fill="currentColor" />
          <circle cx="10" cy="10" r="1.7" fill="currentColor" />
          <circle cx="15.5" cy="10" r="1.7" fill="currentColor" />
        </svg>
      </button>

      {open &&
        createPortal(
          <div
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={`Acciones para ${materia}`}
            className="cg-subject-menu"
            style={position}
            onKeyDown={onKeyDown}
          >
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="cg-subject-menu__item"
              onClick={() => run(pinned ? onUnpin : onPin)}
            >
              {pinned ? `Soltar el grupo ${seccion}` : `Fijar el grupo ${seccion}`}
              <span className="cg-subject-menu__hint">
                {pinned
                  ? 'Vuelven las opciones con otros grupos'
                  : 'Solo verás opciones con este grupo'}
              </span>
            </button>
            {onExclude && (
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="cg-subject-menu__item"
                onClick={() => run(onExclude)}
              >
                Excluir a {formatPersonName(profesor)}
                <span className="cg-subject-menu__hint">
                  Se guarda en tu cuenta, como en Materias
                </span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="cg-subject-menu__item"
              onClick={() => run(onDrop)}
            >
              Quitar por ahora
              <span className="cg-subject-menu__hint">Sigue en tu lista de Materias</span>
            </button>
            <div className="cg-subject-menu__divider" role="separator" />
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={overlap}
              tabIndex={-1}
              className="cg-subject-menu__item cg-subject-menu__item--check"
              onClick={() => run(() => onToggleOverlap(!overlap))}
            >
              <span className="cg-subject-menu__box" aria-hidden="true">
                {overlap && (
                  <svg viewBox="0 0 16 16" width="14" height="14">
                    <path
                      d="M3 8.5l3 3 7-7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </span>
              <span>
                Permitir empalme en la hora extra
                <span className="cg-subject-menu__hint">
                  Otra clase puede ocupar parte de una clase larga. Te queda al menos 1 h.
                </span>
              </span>
            </button>
          </div>,
          // Inside <main> so it stays in the page's landmarks; main is not positioned.
          document.getElementById('contenido') ?? document.body,
        )}
    </>
  );
}
