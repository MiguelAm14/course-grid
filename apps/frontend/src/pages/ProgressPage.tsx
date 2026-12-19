import { useMemo, useState } from 'react';
import type { ProgressSubject } from '@course-grid/shared';
import { SaveStatus } from '../components/SaveStatus';
import type { SaveState } from '../components/SaveStatus';
import { SegmentedControl } from '../components/SegmentedControl';
import { useStudentData } from '../data/student-data-context';
import { apiFetch } from '../lib/api';
import { runLimited } from '../lib/run-limited';
import { normalizeText } from '../lib/subject-search';
import './ProgressPage.css';

type Filter = 'all' | 'pending' | 'approved';

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M3 8.5l3 3 7-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Which subjects the student already passed (US-02, refined by UX-01). */
export function ProgressPage() {
  const { progress, loading, errors, setProgress } = useStudentData();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [failedNames, setFailedNames] = useState<string[]>([]);

  const subjects = useMemo(
    () =>
      [...(progress ?? [])].sort((a, b) => a.materia.localeCompare(b.materia, 'es')),
    [progress],
  );

  const approvedCount = subjects.filter((subject) => subject.approved).length;
  const totalCredits = subjects.reduce((sum, subject) => sum + (subject.creditos ?? 0), 0);
  const approvedCredits = subjects
    .filter((subject) => subject.approved)
    .reduce((sum, subject) => sum + (subject.creditos ?? 0), 0);

  const needle = normalizeText(query);
  const visible = subjects.filter((subject) => {
    if (filter === 'pending' && subject.approved) {
      return false;
    }
    if (filter === 'approved' && !subject.approved) {
      return false;
    }
    return (
      needle === '' ||
      normalizeText(subject.materia).includes(needle) ||
      normalizeText(subject.clave).includes(needle)
    );
  });
  const visiblePending = visible.filter((subject) => !subject.approved);

  function applyLocally(ids: Set<string>, approved: boolean): void {
    setProgress((current) =>
      current.map((subject) =>
        ids.has(subject.subjectId) ? { ...subject, approved } : subject,
      ),
    );
  }

  /** Optimistic update; whatever the API rejects goes back and is reported. */
  async function save(targets: ProgressSubject[], approved: boolean): Promise<void> {
    if (targets.length === 0) {
      return;
    }

    setFailedNames([]);
    setSaveState('saving');
    applyLocally(new Set(targets.map((subject) => subject.subjectId)), approved);

    const { failed } = await runLimited(targets, (subject) =>
      apiFetch(`/progress/subjects/${subject.subjectId}/approval`, {
        method: 'PUT',
        body: JSON.stringify({ approved }),
      }),
    );

    if (failed.length === 0) {
      setSaveState('saved');
      return;
    }

    applyLocally(new Set(failed.map(({ item }) => item.subjectId)), !approved);
    setFailedNames(failed.map(({ item }) => item.materia));
    setSaveState('error');
  }

  if (loading.progress && progress === null) {
    return <p className="cg-loading">Cargando…</p>;
  }

  if (progress === null) {
    return (
      <p role="alert" className="cg-progress__error">
        {errors.progress ?? 'No pudimos cargar tu avance. Inténtalo de nuevo.'}
      </p>
    );
  }

  const percent = totalCredits > 0 ? (approvedCredits / totalCredits) * 100 : 0;

  return (
    <div className="cg-progress">
      <header className="cg-progress__header">
        <div>
          <h1>
            {approvedCount} de {subjects.length} materias aprobadas
          </h1>
          <p className="cg-progress__lead">
            Marca las que ya aprobaste. No te las mostraremos al elegir materias.
          </p>
        </div>

        {/* The save status shows even when the plan has no credit data. */}
        <div className="cg-progress__credits">
          <div className="cg-progress__credits-row">
            {totalCredits > 0 && (
              <p>
                <strong>{approvedCredits}</strong> de {totalCredits} créditos
              </p>
            )}
            <SaveStatus
              status={saveState}
              errorMessage={`No se guardó: ${failedNames.join(', ')}. Inténtalo de nuevo.`}
            />
          </div>
          {totalCredits > 0 && (
            <div
              className="cg-progress__bar"
              role="progressbar"
              aria-label="Créditos aprobados"
              aria-valuemin={0}
              aria-valuemax={totalCredits}
              aria-valuenow={approvedCredits}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
          )}
        </div>
      </header>

      {subjects.length === 0 ? (
        <p className="cg-progress__empty">Este plan no tiene materias registradas.</p>
      ) : (
        <>
          <div className="cg-progress__filters">
            <SegmentedControl<Filter>
              label="Mostrar materias"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Todas', count: subjects.length },
                { value: 'pending', label: 'Pendientes', count: subjects.length - approvedCount },
                { value: 'approved', label: 'Aprobadas', count: approvedCount },
              ]}
            />

            <label className="cg-progress__search">
              <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M13.5 13.5L18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                aria-label="Filtrar por nombre o clave"
                placeholder="Filtrar por nombre o clave"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>

            {needle !== '' && visiblePending.length > 0 && (
              <button
                type="button"
                className="cg-progress__bulk"
                onClick={() => void save(visiblePending, true)}
              >
                {visiblePending.length === 1
                  ? 'Marcar 1 como aprobada'
                  : `Marcar las ${visiblePending.length} como aprobadas`}
              </button>
            )}
          </div>

          {visible.length === 0 ? (
            <p className="cg-progress__empty">No encontramos materias con ese filtro.</p>
          ) : (
            <ul className="cg-progress__grid">
              {visible.map((subject) => (
                <li key={subject.subjectId}>
                  <label
                    className={`cg-progress__tile${subject.approved ? ' cg-progress__tile--approved' : ''}`}
                  >
                    <input
                      type="checkbox"
                      aria-label={subject.materia}
                      checked={subject.approved}
                      onChange={() => void save([subject], !subject.approved)}
                    />
                    <span className="cg-progress__text">
                      <span className="cg-progress__name">{subject.materia}</span>
                      <span className="cg-progress__meta">
                        {subject.clave}
                        {subject.creditos !== null && `, ${subject.creditos} créditos`}
                      </span>
                    </span>
                    {subject.approved && (
                      <span className="cg-progress__badge">
                        <CheckIcon />
                        Aprobada
                      </span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
