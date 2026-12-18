import { useId, useState } from 'react';
import type { ProfessorRef } from '@course-grid/shared';
import './ProfessorPicker.css';

export interface ProfessorPickerProps {
  professors: ProfessorRef[];
  excludedIds: ReadonlySet<string>;
  /** `excluded` is the new state the student asked for. */
  onToggle: (professor: ProfessorRef, excluded: boolean) => void;
}

/** «Profesores: N de M» with a disclosure to choose which ones are allowed. */
export function ProfessorPicker({
  professors,
  excludedIds,
  onToggle,
}: ProfessorPickerProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const allowed = professors.filter(
    (professor) => !excludedIds.has(professor.professorId),
  ).length;

  if (professors.length === 0) {
    return <p className="cg-professors__none">Sin profesores registrados</p>;
  }

  const label =
    open || allowed < professors.length
      ? `Profesores: ${allowed} de ${professors.length}`
      : 'Elegir profesores';

  return (
    <div className="cg-professors">
      <button
        type="button"
        className="cg-professors__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className={open ? 'is-open' : ''}>
          <path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div id={panelId} className="cg-professors__panel">
          <p>Desmarca a los profesores que no quieres. Sus grupos no aparecerán en tus horarios.</p>
          <ul className="cg-professors__list">
            {professors.map((professor) => {
              const excluded = excludedIds.has(professor.professorId);

              return (
                <li key={professor.professorId}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!excluded}
                      onChange={() => onToggle(professor, !excluded)}
                    />
                    <span className={excluded ? 'is-excluded' : undefined}>{professor.nombre}</span>
                    {excluded && <span className="cg-professors__tag">Excluido</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
