import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import type { SavedScheduleResponse } from '@course-grid/shared';
import { formatFreeTime, formatHour, toFacts } from '../lib/schedule-view';
import { Button } from './Button';
import { OverlapChip, OverlapDetails } from './OverlapMark';
import { WeekCalendar } from './WeekCalendar';
import './SavedScheduleCard.css';

const SAVED_DATE = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' });

export interface SavedScheduleCardProps {
  schedule: SavedScheduleResponse;
  colors: Record<string, number>;
  /** Rejects when the server could not rename the schedule. */
  onRename: (name: string) => Promise<void>;
  onDelete: () => void;
  onSearchOther: () => void;
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path
        d="M4 6h12M8 6V4h4v2m-6 0l.7 10h6.6L14 6M8.5 9v4.5m3-4.5v4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 6v5m0 2.5v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** A saved schedule: mini calendar, key facts, rename and delete (FR-031…FR-034). */
export function SavedScheduleCard({
  schedule,
  colors,
  onRename,
  onDelete,
  onSearchOther,
}: SavedScheduleCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(schedule.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    }
  }, [editing]);

  const facts = toFacts(schedule.sections);
  const inactive = schedule.sections.filter((section) => !section.isActive);
  const overlaps = schedule.overlaps ?? [];

  function startEditing(): void {
    setDraft(schedule.name);
    setError(null);
    setEditing(true);
  }

  function cancel(): void {
    setEditing(false);
    setError(null);
  }

  async function commit(): Promise<void> {
    const name = draft.trim();

    if (!name) {
      setError('El nombre no puede quedar vacío.');
      return;
    }

    if (name === schedule.name) {
      cancel();
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await onRename(name);
      setEditing(false);
    } catch {
      setError('No pudimos renombrar el horario. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      void commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
    }
  }

  return (
    <article className={`cg-saved-card${inactive.length > 0 ? ' cg-saved-card--alert' : ''}`}>
      <WeekCalendar
        sections={schedule.sections}
        colors={colors}
        variant="mini"
        label={`Calendario de ${schedule.name}`}
        overlaps={overlaps}
      />

      <div className="cg-saved-card__body">
        {editing ? (
          <div className="cg-saved-card__rename">
            <label>
              <span className="cg-visually-hidden">Nombre del horario</span>
              <input
                ref={input}
                type="text"
                value={draft}
                disabled={saving}
                aria-invalid={error ? true : undefined}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKeyDown}
              />
            </label>
            <div className="cg-saved-card__rename-actions">
              <Button variant="primary" disabled={saving} onClick={() => void commit()}>
                Guardar nombre
              </Button>
              <Button variant="ghost" disabled={saving} onClick={cancel}>
                Cancelar
              </Button>
            </div>
            {error && (
              <p className="cg-saved-card__error" role="alert">
                {error}
              </p>
            )}
          </div>
        ) : (
          <h2>{schedule.name}</h2>
        )}

        <p className="cg-saved-card__facts">
          {facts.entryMin !== null && facts.exitMin !== null
            ? `Entras ${formatHour(facts.entryMin)}, sales ${formatHour(facts.exitMin)}, ${formatFreeTime(facts.freeMinutesWeekly)}`
            : 'Sin clases'}
        </p>
        <p className="cg-saved-card__date">
          Guardado el {SAVED_DATE.format(new Date(schedule.createdAt))}
        </p>
      </div>

      {overlaps.length > 0 && (
        <div className="cg-saved-card__overlap">
          <OverlapChip />
          <OverlapDetails overlaps={overlaps} sections={schedule.sections} />
        </div>
      )}

      {inactive.length > 0 && (
        <div className="cg-saved-card__alert">
          {inactive.map((section) => (
            <p key={section.offeringId}>
              <AlertIcon />
              {`El grupo ${section.seccion} de ${section.materia} ya no está en la oferta.`}
            </p>
          ))}
          <Button variant="danger" onClick={onSearchOther}>
            Buscar otra opción
          </Button>
        </div>
      )}

      <div className="cg-saved-card__actions">
        <Link className="cg-button cg-button--secondary" to={`/schedules?saved=${encodeURIComponent(schedule.id)}`}>
          Ver horario
        </Link>
        {!editing && (
          <Button variant="ghost" onClick={startEditing}>
            Renombrar
          </Button>
        )}
        <button
          type="button"
          className="cg-saved-card__delete"
          aria-label={`Eliminar ${schedule.name}`}
          onClick={onDelete}
        >
          <TrashIcon />
        </button>
      </div>
    </article>
  );
}
