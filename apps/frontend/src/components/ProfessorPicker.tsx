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
    return <p className="cg-professors__summary">Sin profesores registrados</p>;
  }

  return (
    <div className="cg-professors">
      <p className="cg-professors__summary">
        Profesores: {allowed} de {professors.length}
      </p>
      <button
        type="button"
        className="cg-professors__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        Elegir profesores
      </button>

      {open && (
        <ul id={panelId} className="cg-professors__list">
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
                  <span>{professor.nombre}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
