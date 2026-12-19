import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  BlockingFilter,
  DiaSemana,
  HourRange,
  ProfessorRef,
  SelectedSubject,
  SubjectExclusions,
} from '@course-grid/shared';
import { HALF_HOURS, formatHour } from '../lib/hour-range';
import {
  FREE_DEFAULT_MINUTES,
  FREE_MAX_MINUTES,
  FREE_STEP_MINUTES,
  MAX_BLOCKED_TIMES,
  NO_SETTINGS,
  SORT_OPTIONS,
  WEEKDAYS,
  WEEKDAY_ABBR,
  blockedValue,
  freeValue,
  hasTemporarySettings,
  hoursValue,
  overlapValue,
  professorsValue,
  rowZeroNotes,
  sortValue,
  subjectsValue,
} from '../lib/schedule-settings-view';
import type {
  BlockedTimeDraft,
  RowValue,
  ScheduleSettings,
  SettingsRow,
} from '../lib/schedule-settings-view';
import { formatDuration, formatPersonName } from '../lib/schedule-view';
import { HourRangeControl } from './HourRangeControl';
import './OptionsPanel.css';

export interface OptionsPanelProps {
  settings: ScheduleSettings;
  onSettingsChange: (next: ScheduleSettings) => void;
  /** The saved class hours; changing them saves them in the account. */
  hours: HourRange;
  onHoursChange: (next: HourRange) => void;
  subjects: SelectedSubject[];
  exclusions: SubjectExclusions[];
  onIncludeProfessor: (subjectId: string, professor: ProfessorRef) => void;
  /** Null until the first answer arrives. */
  total: number | null;
  totalWithoutFilters: number | null;
  blockingFilters: BlockingFilter[];
  /** «Soltamos el grupo 3 de …»: pinned groups the offering no longer has. */
  notice: string | null;
  onDismissNotice: () => void;
  /** Id for the «Ajustes» heading, so a dialog can name itself with it. */
  titleId?: string;
  /** «Ocultar» on the desktop, the close button in the bottom sheet. */
  headerAction?: ReactNode;
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`cg-panel__chevron${open ? ' is-open' : ''}`}
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
    >
      <path
        d="M7 10l5 5 5-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Value({ value }: { value: RowValue }) {
  return (
    <span className={`cg-panel__value${value.changed ? ' cg-panel__value--changed' : ''}`}>
      {value.text}
    </span>
  );
}

interface RowProps {
  id: SettingsRow;
  label: string;
  value: RowValue;
  note?: string;
  open: boolean;
  onToggle: (id: SettingsRow) => void;
  children: ReactNode;
}

function Row({ id, label, value, note, open, onToggle, children }: RowProps) {
  const base = useId();
  const buttonId = `${base}-button`;
  const bodyId = `${base}-body`;

  return (
    <li className="cg-panel__row">
      <h3 className="cg-panel__row-head">
        <button
          id={buttonId}
          type="button"
          className="cg-panel__toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => onToggle(id)}
        >
          <span className="cg-panel__label">
            {label}
            {note && <span className="cg-panel__note">{note}</span>}
          </span>
          <Value value={value} />
          <Chevron open={open} />
        </button>
      </h3>
      <div
        id={bodyId}
        role="region"
        aria-labelledby={buttonId}
        className="cg-panel__body"
        hidden={!open}
      >
        {open && children}
      </div>
    </li>
  );
}

function HourSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();

  return (
    <div className="cg-panel__field">
      <label htmlFor={id}>{label}</label>
      <span className="cg-panel__select">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {HALF_HOURS.map((hour) => (
            <option key={hour} value={hour}>
              {formatHour(hour)}
            </option>
          ))}
        </select>
        <Chevron open={false} />
      </span>
    </div>
  );
}

function BlockedTimeEditor({
  blocked,
  position,
  onChange,
  onRemove,
}: {
  blocked: BlockedTimeDraft;
  position: number;
  onChange: (next: BlockedTimeDraft) => void;
  onRemove: () => void;
}) {
  const noteId = useId();
  // A new blocked time starts with no days: picking them is the next step, not a mistake.
  const error =
    blocked.desde >= blocked.hasta ? 'La hora de inicio tiene que ser antes que la de fin.' : null;
  const pickDays = !error && blocked.dias.length === 0;

  function toggleDay(day: DiaSemana): void {
    const dias = blocked.dias.includes(day)
      ? blocked.dias.filter((item) => item !== day)
      : WEEKDAYS.filter((item) => item === day || blocked.dias.includes(item));
    onChange({ ...blocked, dias });
  }

  return (
    <li className="cg-panel__blocked">
      <fieldset aria-describedby={error || pickDays ? noteId : undefined}>
        <legend className="cg-visually-hidden">Horario apartado {position}</legend>
        <div className="cg-panel__fields">
          <HourSelect
            label="Desde"
            value={blocked.desde}
            onChange={(desde) => onChange({ ...blocked, desde })}
          />
          <HourSelect
            label="Hasta"
            value={blocked.hasta}
            onChange={(hasta) => onChange({ ...blocked, hasta })}
          />
        </div>
        <div className="cg-panel__days" role="group" aria-label="Días">
          {WEEKDAYS.map((day) => (
            <button
              key={day}
              type="button"
              className="cg-panel__day"
              aria-pressed={blocked.dias.includes(day)}
              aria-label={day}
              onClick={() => toggleDay(day)}
            >
              {WEEKDAY_ABBR[day]}
            </button>
          ))}
          <button
            type="button"
            className="cg-panel__link cg-panel__remove"
            aria-label={`Quitar el horario apartado ${position}`}
            onClick={onRemove}
          >
            Quitar
          </button>
        </div>
        {error && (
          <p id={noteId} className="cg-panel__error">
            {error} No lo tomamos en cuenta hasta que lo corrijas.
          </p>
        )}
        {pickDays && (
          <p id={noteId} className="cg-panel__hint">
            Elige los días.
          </p>
        )}
      </fieldset>
    </li>
  );
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The «Ajustes» panel of Horarios (FR-028, FR-029): one row per setting with its
 * current value, only one open at a time. Changed values wear the highlighter.
 * It only edits the settings; the page sends them and the API does the rest.
 */
export function OptionsPanel({
  settings,
  onSettingsChange,
  hours,
  onHoursChange,
  subjects,
  exclusions,
  onIncludeProfessor,
  total,
  totalWithoutFilters,
  blockingFilters,
  notice,
  onDismissNotice,
  titleId,
  headerAction,
}: OptionsPanelProps) {
  const [openRow, setOpenRow] = useState<SettingsRow | null>(null);
  const sortName = useId();
  const freeName = useId();
  const notes = rowZeroNotes(blockingFilters);
  const excludedCount = exclusions.reduce((sum, entry) => sum + entry.profesores.length, 0);
  const materiaOf = (subjectId: string) =>
    subjects.find((subject) => subject.subjectId === subjectId)?.materia ?? '';

  const toggle = (id: SettingsRow) => setOpenRow((current) => (current === id ? null : id));
  const change = (patch: Partial<ScheduleSettings>) => onSettingsChange({ ...settings, ...patch });

  const freeMode =
    settings.maxFreeMinutes === null ? 'any' : settings.maxFreeMinutes === 0 ? 'none' : 'upTo';

  function setBlocked(next: BlockedTimeDraft[]): void {
    change({ blockedTimes: next });
  }

  function addBlocked(): void {
    const id = settings.blockedTimes.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    setBlocked([
      ...settings.blockedTimes,
      { id, desde: '14:00', hasta: '15:00', dias: [] },
    ]);
  }

  function dropSubject(subjectId: string, dropped: boolean): void {
    change({
      droppedSubjectIds: dropped
        ? [...settings.droppedSubjectIds, subjectId]
        : settings.droppedSubjectIds.filter((id) => id !== subjectId),
      pinned: dropped
        ? settings.pinned.filter((pin) => pin.subjectId !== subjectId)
        : settings.pinned,
    });
  }

  function toggleOverlap(subjectId: string, checked: boolean): void {
    change({
      overlapSubjectIds: checked
        ? [...settings.overlapSubjectIds, subjectId]
        : settings.overlapSubjectIds.filter((id) => id !== subjectId),
    });
  }

  return (
    <section className="cg-panel" aria-labelledby={titleId}>
      <div className="cg-panel__head">
        <h2 id={titleId} className="cg-panel__title">
          Ajustes
        </h2>
        {headerAction}
      </div>

      <p className="cg-panel__status" role="status">
        {total === null || totalWithoutFilters === null ? (
          'Buscando opciones…'
        ) : (
          <>
            <strong className={total === 0 ? 'cg-panel__zero' : undefined}>
              {total} de {totalWithoutFilters}
            </strong>{' '}
            {totalWithoutFilters === 1 ? 'opción la cumple' : 'opciones los cumplen'}
          </>
        )}
      </p>

      {notice && (
        <div className="cg-panel__notice">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <path d="M8 7v4M8 4.8v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <p>{notice}</p>
          <button
            type="button"
            className="cg-panel__dismiss"
            aria-label="Cerrar aviso"
            onClick={onDismissNotice}
          >
            ×
          </button>
        </div>
      )}

      <ul className="cg-panel__rows">
        <Row id="sort" label="Ordenar" value={sortValue(settings.sort)} open={openRow === 'sort'} onToggle={toggle}>
          <fieldset className="cg-panel__choices">
            <legend className="cg-visually-hidden">Ordenar las opciones</legend>
            {SORT_OPTIONS.map((option) => (
              <label key={option.label} className="cg-panel__choice">
                <input
                  type="radio"
                  name={sortName}
                  checked={settings.sort === option.value}
                  onChange={() => change({ sort: option.value })}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
        </Row>

        <Row
          id="hours"
          label="Horas de clase"
          value={hoursValue(hours)}
          note={notes.hours}
          open={openRow === 'hours'}
          onToggle={toggle}
        >
          <HourRangeControl value={hours} onChange={onHoursChange} />
          <p className="cg-panel__hint">Se guarda en tu cuenta, igual que en Materias.</p>
        </Row>

        <Row
          id="free"
          label="Horas libres"
          value={freeValue(settings.maxFreeMinutes)}
          note={notes.free}
          open={openRow === 'free'}
          onToggle={toggle}
        >
          <fieldset className="cg-panel__choices">
            <legend className="cg-visually-hidden">Horas libres a la semana</legend>
            <label className="cg-panel__choice">
              <input
                type="radio"
                name={freeName}
                checked={freeMode === 'any'}
                onChange={() => change({ maxFreeMinutes: null })}
              />
              Las que sean
            </label>
            <label className="cg-panel__choice">
              <input
                type="radio"
                name={freeName}
                checked={freeMode === 'none'}
                onChange={() => change({ maxFreeMinutes: 0 })}
              />
              Ninguna, sin huecos
            </label>
            <label className="cg-panel__choice">
              <input
                type="radio"
                name={freeName}
                checked={freeMode === 'upTo'}
                onChange={() => change({ maxFreeMinutes: FREE_DEFAULT_MINUTES })}
              />
              Hasta
            </label>
            <div className="cg-panel__stepper">
              <button
                type="button"
                aria-label="Una hora menos"
                disabled={freeMode !== 'upTo' || (settings.maxFreeMinutes ?? 0) <= FREE_STEP_MINUTES}
                onClick={() =>
                  change({ maxFreeMinutes: (settings.maxFreeMinutes ?? 0) - FREE_STEP_MINUTES })
                }
              >
                −
              </button>
              <output aria-live="polite">
                {freeMode === 'upTo' ? formatDuration(settings.maxFreeMinutes ?? 0) : '—'}
              </output>
              <button
                type="button"
                aria-label="Una hora más"
                disabled={freeMode !== 'upTo' || (settings.maxFreeMinutes ?? 0) >= FREE_MAX_MINUTES}
                onClick={() =>
                  change({ maxFreeMinutes: (settings.maxFreeMinutes ?? 0) + FREE_STEP_MINUTES })
                }
              >
                +
              </button>
            </div>
            <p className="cg-panel__hint cg-panel__hint--indent">
              a la semana, sumando los huecos entre clases
            </p>
          </fieldset>
        </Row>

        <Row
          id="blocked"
          label="Horas apartadas"
          value={blockedValue(settings.blockedTimes)}
          note={notes.blocked}
          open={openRow === 'blocked'}
          onToggle={toggle}
        >
          <p className="cg-panel__hint">Ninguna clase toca estas horas en los días marcados.</p>
          {settings.blockedTimes.length > 0 && (
            <ul className="cg-panel__list">
              {settings.blockedTimes.map((blocked, position) => (
                <BlockedTimeEditor
                  key={blocked.id}
                  blocked={blocked}
                  position={position + 1}
                  onChange={(next) =>
                    setBlocked(settings.blockedTimes.map((item) => (item.id === next.id ? next : item)))
                  }
                  onRemove={() =>
                    setBlocked(settings.blockedTimes.filter((item) => item.id !== blocked.id))
                  }
                />
              ))}
            </ul>
          )}
          <button
            type="button"
            className="cg-panel__link"
            disabled={settings.blockedTimes.length >= MAX_BLOCKED_TIMES}
            onClick={addBlocked}
          >
            + Apartar un horario
          </button>
          {settings.blockedTimes.length >= MAX_BLOCKED_TIMES && (
            <p className="cg-panel__hint">Puedes apartar hasta {MAX_BLOCKED_TIMES} horarios.</p>
          )}
        </Row>

        <Row
          id="subjects"
          label="Materias"
          value={subjectsValue(settings.droppedSubjectIds.length, settings.pinned.length)}
          note={notes.subjects}
          open={openRow === 'subjects'}
          onToggle={toggle}
        >
          <p className="cg-panel__hint">
            Quitar una materia por ahora no la borra de tu lista de Materias.
          </p>
          <ul className="cg-panel__chips">
            {subjects.map((subject) => {
              const dropped = settings.droppedSubjectIds.includes(subject.subjectId);

              return (
                <li key={subject.subjectId} className={`cg-chip${dropped ? ' is-dropped' : ''}`}>
                  <span className="cg-chip__label">
                    {subject.materia}
                    {dropped && <span className="cg-visually-hidden">Quitada por ahora</span>}
                  </span>
                  <button
                    type="button"
                    className="cg-chip__action"
                    aria-label={`${dropped ? 'Incluir' : 'Quitar por ahora'} ${subject.materia}`}
                    onClick={() => dropSubject(subject.subjectId, !dropped)}
                  >
                    {dropped ? <PlusIcon /> : <CrossIcon />}
                  </button>
                </li>
              );
            })}
          </ul>
          {settings.pinned.length > 0 && (
            <>
              <p className="cg-panel__subhead">Grupos fijos</p>
              <ul className="cg-panel__chips">
                {settings.pinned.map((pin) => (
                  <li key={pin.offeringId} className="cg-chip">
                    <span className="cg-chip__label">
                      Grupo {pin.seccion} · {pin.materia}
                    </span>
                    <button
                      type="button"
                      className="cg-chip__action"
                      aria-label={`Soltar el grupo ${pin.seccion} de ${pin.materia}`}
                      onClick={() =>
                        change({ pinned: settings.pinned.filter((item) => item !== pin) })
                      }
                    >
                      <CrossIcon />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Row>

        <Row
          id="professors"
          label="Profesores excluidos"
          value={professorsValue(excludedCount)}
          open={openRow === 'professors'}
          onToggle={toggle}
        >
          {excludedCount === 0 ? (
            <p className="cg-panel__hint">
              No has excluido a ningún profesor. Puedes hacerlo desde el menú ··· de cada materia
              o en Materias.
            </p>
          ) : (
            <>
              <ul className="cg-panel__list">
                {exclusions.flatMap((entry) =>
                  entry.profesores.map((professor) => {
                    const name = formatPersonName(professor.nombre);

                    return (
                      <li key={`${entry.subjectId}-${professor.professorId}`} className="cg-panel__item">
                        <span className="cg-panel__item-name">
                          {name}
                          <span className="cg-panel__item-hint">{materiaOf(entry.subjectId)}</span>
                        </span>
                        <button
                          type="button"
                          className="cg-panel__link"
                          aria-label={`Volver a incluir a ${name} en ${materiaOf(entry.subjectId)}`}
                          onClick={() => onIncludeProfessor(entry.subjectId, professor)}
                        >
                          Volver a incluir
                        </button>
                      </li>
                    );
                  }),
                )}
              </ul>
              <p className="cg-panel__hint">Se guarda en tu cuenta, igual que en Materias.</p>
            </>
          )}
        </Row>

        <Row
          id="overlap"
          label="Empalme"
          value={overlapValue(settings.overlapSubjectIds.length)}
          open={openRow === 'overlap'}
          onToggle={toggle}
        >
          <p className="cg-panel__hint cg-panel__hint--body">
            Si una clase de la materia dura más de 1 hora, otra clase puede empalmarse con ella.
            Siempre te queda al menos 1 hora. Solo en las materias que marques.
          </p>
          <fieldset className="cg-panel__choices">
            <legend className="cg-visually-hidden">Materias que aceptan empalme</legend>
            {subjects.map((subject) => (
              <label key={subject.subjectId} className="cg-panel__choice">
                <input
                  type="checkbox"
                  checked={settings.overlapSubjectIds.includes(subject.subjectId)}
                  onChange={(event) => toggleOverlap(subject.subjectId, event.target.checked)}
                />
                {subject.materia}
              </label>
            ))}
          </fieldset>
        </Row>
      </ul>

      {hasTemporarySettings(settings) && (
        <button
          type="button"
          className="cg-panel__link cg-panel__reset"
          onClick={() => onSettingsChange(NO_SETTINGS)}
        >
          Quitar mis ajustes
        </button>
      )}
    </section>
  );
}
