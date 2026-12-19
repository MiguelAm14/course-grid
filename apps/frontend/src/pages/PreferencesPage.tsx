import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  HourRange,
  ProfessorRef,
  SelectedSubject,
  SubjectExclusions,
  SubjectSearchResponse,
  SubjectSearchResult,
} from '@course-grid/shared';
import { BottomActionBar } from '../components/BottomActionBar';
import { Button } from '../components/Button';
import { HourRangeControl } from '../components/HourRangeControl';
import { ProfessorPicker } from '../components/ProfessorPicker';
import { SaveStatus } from '../components/SaveStatus';
import type { SaveState } from '../components/SaveStatus';
import { SubjectCombobox } from '../components/SubjectCombobox';
import { useStudentData } from '../data/student-data-context';
import { apiFetch } from '../lib/api';
import { pendingSuggestions } from '../lib/subject-search';
import { useSubjectColors } from '../lib/subject-colors';
import './PreferencesPage.css';

const NO_LIMITS: HourRange = { desde: null, hasta: null };

const SUGGESTION_LIMIT = 8;

function byClave(a: { clave: string }, b: { clave: string }): number {
  return a.clave.localeCompare(b.clave);
}

function updateExclusions(
  current: SubjectExclusions[],
  subjectId: string,
  professor: ProfessorRef,
  excluded: boolean,
): SubjectExclusions[] {
  const group = current.find((entry) => entry.subjectId === subjectId);
  const others = current.filter((entry) => entry.subjectId !== subjectId);
  const kept = (group?.profesores ?? []).filter(
    (entry) => entry.professorId !== professor.professorId,
  );
  const profesores = excluded ? [...kept, professor] : kept;

  if (profesores.length === 0) {
    return others;
  }

  return [
    ...others,
    {
      subjectId,
      profesores: profesores.sort((a, b) => a.nombre.localeCompare(b.nombre)),
    },
  ];
}

/** Materias: pick subjects, allowed professors and class hours; saved as you go. */
export function PreferencesPage() {
  const navigate = useNavigate();
  const { plan, progress, preferences, loading, errors, setPreferences } =
    useStudentData();
  const [catalog, setCatalog] = useState<SubjectSearchResult[] | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [save, setSave] = useState<{ state: SaveState; message: string | null }>({
    state: 'idle',
    message: null,
  });
  const pendingSaves = useRef(0);
  const planCode = plan?.code ?? null;

  useEffect(() => {
    if (planCode === null) {
      return;
    }

    let active = true;

    apiFetch<SubjectSearchResponse>(
      `/catalog/subjects?plan=${encodeURIComponent(planCode)}`,
    )
      .then((response) => {
        if (active) {
          setCatalog(response.subjects);
        }
      })
      .catch(() => {
        if (active) {
          setCatalogError(true);
        }
      });

    return () => {
      active = false;
    };
  }, [planCode]);

  const selected = useMemo(
    () => preferences?.selectedSubjects ?? [],
    [preferences],
  );
  const exclusions = useMemo(() => preferences?.exclusions ?? [], [preferences]);
  const hours = preferences?.hours ?? NO_LIMITS;
  const colors = useSubjectColors(selected);

  const approvedIds = useMemo(
    () =>
      new Set(
        (progress ?? [])
          .filter((subject) => subject.approved)
          .map((subject) => subject.subjectId),
      ),
    [progress],
  );
  const selectedIds = useMemo(
    () => new Set(selected.map((subject) => subject.subjectId)),
    [selected],
  );
  const suggestions = useMemo(
    () =>
      catalog
        ? pendingSuggestions(catalog, approvedIds, selectedIds).slice(0, SUGGESTION_LIMIT)
        : [],
    [catalog, approvedIds, selectedIds],
  );

  /** Applies a change at once, saves it and undoes it with `revert` on failure. */
  const persist = useCallback(
    async (
      request: () => Promise<unknown>,
      revert: () => void,
      failure: string,
    ): Promise<void> => {
      pendingSaves.current += 1;
      setSave({ state: 'saving', message: null });

      try {
        await request();
        pendingSaves.current -= 1;

        if (pendingSaves.current === 0) {
          setSave({ state: 'saved', message: null });
        }
      } catch {
        pendingSaves.current -= 1;
        revert();
        setSave({ state: 'error', message: failure });
      }
    },
    [],
  );

  function add(subject: SubjectSearchResult): void {
    if (selectedIds.has(subject.subjectId)) {
      return;
    }

    const draft: SelectedSubject = {
      subjectId: subject.subjectId,
      clave: subject.clave,
      materia: subject.materia,
      creditos: subject.creditos,
    };

    setPreferences((current) => ({
      ...current,
      selectedSubjects: [...current.selectedSubjects, draft].sort(byClave),
    }));
    void persist(
      () => apiFetch(`/preferences/subjects/${subject.subjectId}`, { method: 'PUT' }),
      () =>
        setPreferences((current) => ({
          ...current,
          selectedSubjects: current.selectedSubjects.filter(
            (item) => item.subjectId !== subject.subjectId,
          ),
        })),
      `No se guardó «${subject.materia}». Inténtalo de nuevo.`,
    );
  }

  function remove(subject: SelectedSubject): void {
    setPreferences((current) => ({
      ...current,
      selectedSubjects: current.selectedSubjects.filter(
        (item) => item.subjectId !== subject.subjectId,
      ),
    }));
    void persist(
      () => apiFetch(`/preferences/subjects/${subject.subjectId}`, { method: 'DELETE' }),
      () =>
        setPreferences((current) => ({
          ...current,
          selectedSubjects: [...current.selectedSubjects, subject].sort(byClave),
        })),
      `No se quitó «${subject.materia}». Inténtalo de nuevo.`,
    );
  }

  function toggleProfessor(
    subject: SelectedSubject,
    professor: ProfessorRef,
    excluded: boolean,
  ): void {
    const apply = (value: boolean) =>
      setPreferences((current) => ({
        ...current,
        exclusions: updateExclusions(current.exclusions, subject.subjectId, professor, value),
      }));

    apply(excluded);
    void persist(
      () =>
        apiFetch(
          `/preferences/subjects/${subject.subjectId}/exclusions/${professor.professorId}`,
          { method: excluded ? 'PUT' : 'DELETE' },
        ),
      () => apply(!excluded),
      `No se guardó el cambio de profesores de «${subject.materia}». Inténtalo de nuevo.`,
    );
  }

  function changeHours(next: HourRange): void {
    const previous = hours;
    setPreferences((current) => ({ ...current, hours: next }));
    void persist(
      () =>
        apiFetch('/preferences/hours', {
          method: 'PUT',
          body: JSON.stringify(next),
        }),
      () => setPreferences((current) => ({ ...current, hours: previous })),
      'No se guardaron tus horas de clase. Inténtalo de nuevo.',
    );
  }

  function professorsFor(subjectId: string): ProfessorRef[] {
    const merged = new Map<string, ProfessorRef>();
    const fromCatalog =
      catalog?.find((subject) => subject.subjectId === subjectId)?.profesores ?? [];
    const fromExclusions =
      exclusions.find((entry) => entry.subjectId === subjectId)?.profesores ?? [];

    for (const professor of [...fromCatalog, ...fromExclusions]) {
      merged.set(professor.professorId, professor);
    }

    return [...merged.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  const waiting =
    loading.plan || loading.preferences || (planCode !== null && catalog === null && !catalogError);

  if (waiting) {
    return <p className="cg-loading">Cargando…</p>;
  }

  const loadError =
    errors.preferences ??
    errors.plan ??
    (catalogError ? 'No pudimos cargar las materias del plan. Recarga la página.' : null);

  const credits = selected.reduce((total, subject) => total + (subject.creditos ?? 0), 0);

  return (
    <div className="cg-materias">
      <div className="cg-materias__main">
        <header className="cg-materias__header">
          <h1>¿Qué vas a llevar?</h1>
          <div className="cg-materias__lead">
            <p>Elige las materias del próximo semestre y, si quieres, los profesores.</p>
            <SaveStatus status={save.state} errorMessage={save.message} />
          </div>
        </header>

        {loadError && (
          <p role="alert" className="cg-materias__error">
            {loadError}
          </p>
        )}

        {plan === null ? (
          <p>No hay planes disponibles.</p>
        ) : (
          catalog && (
            <section className="cg-materias__search" aria-label="Agregar materias">
              <SubjectCombobox
                catalog={catalog}
                approvedIds={approvedIds}
                selectedIds={selectedIds}
                onAdd={add}
              />

              {suggestions.length > 0 && (
                <div className="cg-suggestions">
                  <h2>Pendientes de tu plan</h2>
                  <p>Materias que aún no apruebas y no están en tu selección.</p>
                  <ul>
                    {suggestions.map((subject) => (
                      <li key={subject.subjectId}>
                        <button
                          type="button"
                          className="cg-suggestions__chip"
                          aria-label={`Agregar ${subject.materia}`}
                          onClick={() => add(subject)}
                        >
                          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                          </svg>
                          {subject.materia}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )
        )}

        <section aria-labelledby="selection-title">
          <h2 id="selection-title">Tu selección</h2>

          {selected.length === 0 ? (
            <p className="cg-materias__empty">
              Aún no has elegido materias. Búscalas arriba o toca una sugerencia.
            </p>
          ) : (
            <ul className="cg-selection">
              {selected.map((subject) => {
                const professors = professorsFor(subject.subjectId);
                const excludedIds = new Set(
                  exclusions
                    .find((entry) => entry.subjectId === subject.subjectId)
                    ?.profesores.map((professor) => professor.professorId) ?? [],
                );

                return (
                  <li
                    key={subject.subjectId}
                    className={`cg-selection__item cg-hl-${colors[subject.subjectId] ?? 0}`}
                  >
                    <span className="cg-selection__swatch" aria-hidden="true" />
                    <div className="cg-selection__body">
                      <p className="cg-selection__name">{subject.materia}</p>
                      <p className="cg-selection__meta">
                        {subject.clave}
                        {subject.creditos !== null && `, ${subject.creditos} créditos`}
                      </p>
                    </div>
                    <ProfessorPicker
                      professors={professors}
                      excludedIds={excludedIds}
                      onToggle={(professor, excluded) =>
                        toggleProfessor(subject, professor, excluded)
                      }
                    />
                    <button
                      type="button"
                      className="cg-selection__remove"
                      aria-label={`Quitar ${subject.materia}`}
                      onClick={() => remove(subject)}
                    >
                      <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                        <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <aside className="cg-materias__aside">
        <section className="cg-materias__hours" aria-labelledby="hours-title">
          <h2 id="hours-title">Horas de clase</h2>
          <HourRangeControl value={hours} onChange={changeHours} presets />
          <p className="cg-materias__hint">
            Mañana es salir antes de las 15:00 y tarde es entrar después de las 12:00. También
            eliges cualquier hora o media hora.
          </p>
        </section>

        <div className="cg-materias__summary">
          <p className="cg-materias__count">
            <strong>
              {selected.length} {selected.length === 1 ? 'materia' : 'materias'}
            </strong>
            , {credits} créditos
          </p>
          <p className="cg-materias__hint">Buscamos todas las combinaciones sin empalmes.</p>
          <BottomActionBar>
            <p className="cg-materias__bar-count">
              <strong>
                {selected.length} {selected.length === 1 ? 'materia' : 'materias'}
              </strong>
              , {credits} créditos
            </p>
            <Button
              variant="primary"
              disabled={selected.length === 0}
              onClick={() => void navigate('/schedules')}
            >
              Ver horarios
            </Button>
          </BottomActionBar>
        </div>
      </aside>
    </div>
  );
}
