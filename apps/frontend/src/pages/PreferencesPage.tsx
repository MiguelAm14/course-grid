import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  CatalogPlanSummary,
  PreferencesResponse,
  ProfessorRef,
  SelectedSubject,
  SelectionResponse,
  Shift,
  ShiftPayload,
  SubjectExclusions,
  SubjectSearchResponse,
  SubjectSearchResult,
} from '@course-grid/shared';
import { apiFetch } from '../lib/api';
import { pickDefaultPlan } from '../lib/plans';

const SHIFT_OPTIONS: { value: Shift; label: string }[] = [
  { value: 'ANY', label: 'Sin preferencia' },
  { value: 'MORNING', label: 'Solo mañana' },
  { value: 'AFTERNOON', label: 'Solo tarde' },
];

function byClave(a: { clave: string }, b: { clave: string }): number {
  return a.clave.localeCompare(b.clave);
}

function mergeCatalog(
  current: SubjectSearchResult[],
  incoming: SubjectSearchResult[],
): SubjectSearchResult[] {
  const byId = new Map(current.map((subject) => [subject.subjectId, subject]));

  for (const subject of incoming) {
    byId.set(subject.subjectId, subject);
  }

  return [...byId.values()].sort(byClave);
}

function updateExclusions(
  current: SubjectExclusions[],
  subjectId: string,
  professor: ProfessorRef,
  excluded: boolean,
): SubjectExclusions[] {
  const group = current.find((entry) => entry.subjectId === subjectId) ?? {
    subjectId,
    profesores: [],
  };
  const profesores = excluded
    ? [...group.profesores, professor]
    : group.profesores.filter(
        (entry) => entry.professorId !== professor.professorId,
      );
  const others = current
    .filter((entry) => entry.subjectId !== subjectId)
    .map((entry) => ({ ...entry, profesores: [...entry.profesores] }));

  if (profesores.length === 0) {
    return others;
  }

  return [
    ...others,
    {
      subjectId,
      profesores: [...profesores].sort((a, b) =>
        a.nombre.localeCompare(b.nombre),
      ),
    },
  ];
}

/** Cart and subject search for the next semester. */
export function PreferencesPage() {
  const [plan, setPlan] = useState<CatalogPlanSummary | null>(null);
  const [selected, setSelected] = useState<SelectedSubject[]>([]);
  const [catalog, setCatalog] = useState<SubjectSearchResult[]>([]);
  const [exclusions, setExclusions] = useState<SubjectExclusions[]>([]);
  const [shift, setShift] = useState<Shift>('ANY');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SubjectSearchResult[]>([]);
  const [selectedResultId, setSelectedResultId] = useState('');
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingExclusionKey, setSavingExclusionKey] = useState<string | null>(
    null,
  );
  const [savingShift, setSavingShift] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const plans = await apiFetch<CatalogPlanSummary[]>('/catalog/plans');
        const firstPlan = pickDefaultPlan(plans);

        if (!active) {
          return;
        }

        const [preferences, catalogResponse] = await Promise.all([
          apiFetch<PreferencesResponse>('/preferences'),
          firstPlan
            ? apiFetch<SubjectSearchResponse>(
                `/catalog/subjects?plan=${encodeURIComponent(firstPlan.code)}`,
              )
            : Promise.resolve(null),
        ]);

        if (!active) {
          return;
        }

        setPlan(firstPlan);
        setSelected([...preferences.selectedSubjects]);
        setExclusions(
          preferences.exclusions.map((entry) => ({
            subjectId: entry.subjectId,
            profesores: [...entry.profesores],
          })),
        );
        setShift(preferences.shift);
        setCatalog(catalogResponse?.subjects ?? []);
      } catch {
        if (active) {
          setError('No pudimos cargar tus preferencias. Inténtalo de nuevo.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  async function search(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (!plan) {
      return;
    }

    const text = query.trim();
    setSearching(true);
    setSearched(true);
    setError(null);

    try {
      const response = await apiFetch<SubjectSearchResponse>(
        `/catalog/subjects?plan=${encodeURIComponent(plan.code)}&q=${encodeURIComponent(text)}`,
      );
      setResults(response.subjects);
      setSelectedResultId('');
      setCatalog((current) => mergeCatalog(current, response.subjects));
    } catch {
      setError('No pudimos buscar materias. Inténtalo de nuevo.');
    } finally {
      setSearching(false);
    }
  }

  async function add(subject: SubjectSearchResult): Promise<void> {
    if (selected.some((item) => item.subjectId === subject.subjectId)) {
      return;
    }

    const previous = selected;
    const draft: SelectedSubject = {
      subjectId: subject.subjectId,
      clave: subject.clave,
      materia: subject.materia,
      creditos: subject.creditos,
    };

    setSelected([...selected, draft].sort(byClave));
    setSavingId(subject.subjectId);
    setError(null);

    try {
      await apiFetch<SelectionResponse>(
        `/preferences/subjects/${subject.subjectId}`,
        { method: 'PUT' },
      );
    } catch {
      setSelected(previous);
      setError('No pudimos agregar la materia. Inténtalo de nuevo.');
    } finally {
      setSavingId(null);
    }
  }

  const selectedResult =
    results.find((subject) => subject.subjectId === selectedResultId) ?? null;

  async function addSelected(): Promise<void> {
    if (!selectedResult) {
      return;
    }

    await add(selectedResult);
    setSelectedResultId('');
  }

  async function remove(subject: SelectedSubject): Promise<void> {
    const previous = selected;

    setSelected(
      selected.filter((item) => item.subjectId !== subject.subjectId),
    );
    setSavingId(subject.subjectId);
    setError(null);

    try {
      await apiFetch<void>(`/preferences/subjects/${subject.subjectId}`, {
        method: 'DELETE',
      });
    } catch {
      setSelected(previous);
      setError('No pudimos quitar la materia. Inténtalo de nuevo.');
    } finally {
      setSavingId(null);
    }
  }

  function professorsFor(subjectId: string): ProfessorRef[] {
    const fromCatalog =
      catalog.find((subject) => subject.subjectId === subjectId)?.profesores ??
      [];
    const fromExclusions =
      exclusions.find((entry) => entry.subjectId === subjectId)?.profesores ??
      [];
    const merged = new Map<string, ProfessorRef>();

    for (const professor of [...fromCatalog, ...fromExclusions]) {
      merged.set(professor.professorId, professor);
    }

    return [...merged.values()].sort((a, b) =>
      a.nombre.localeCompare(b.nombre),
    );
  }

  function isExcluded(subjectId: string, professorId: string): boolean {
    return exclusions.some(
      (entry) =>
        entry.subjectId === subjectId &&
        entry.profesores.some(
          (professor) => professor.professorId === professorId,
        ),
    );
  }

  async function toggleExclusion(
    subjectId: string,
    professor: ProfessorRef,
    excluded: boolean,
  ): Promise<void> {
    const previous = exclusions;

    setExclusions(updateExclusions(exclusions, subjectId, professor, !excluded));
    setSavingExclusionKey(`${subjectId}:${professor.professorId}`);
    setError(null);

    try {
      await apiFetch<void>(
        `/preferences/subjects/${subjectId}/exclusions/${professor.professorId}`,
        { method: excluded ? 'DELETE' : 'PUT' },
      );
    } catch {
      setExclusions(previous);
      setError('No pudimos actualizar la exclusión. Inténtalo de nuevo.');
    } finally {
      setSavingExclusionKey(null);
    }
  }

  async function changeShift(next: Shift): Promise<void> {
    if (next === shift) {
      return;
    }

    const previous = shift;
    setShift(next);
    setSavingShift(true);
    setError(null);

    try {
      await apiFetch<ShiftPayload>('/preferences/shift', {
        method: 'PUT',
        body: JSON.stringify({ shift: next }),
      });
    } catch {
      setShift(previous);
      setError('No pudimos guardar el turno. Inténtalo de nuevo.');
    } finally {
      setSavingShift(false);
    }
  }

  if (loading) {
    return (
      <main className="preferences">
        <p className="loading">Cargando…</p>
      </main>
    );
  }

  return (
    <main className="preferences">
      <h1>Preferencias</h1>

      {plan && <p className="plan-name">{plan.name ?? plan.code}</p>}

      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}

      <section aria-labelledby="search-title">
        <h2 id="search-title">Buscar materias</h2>

        {!plan ? (
          <p>No hay planes disponibles.</p>
        ) : (
          <form className="search-form" onSubmit={(event) => void search(event)}>
            <label htmlFor="subject-search">Buscar materia</label>
            <input
              id="subject-search"
              type="search"
              value={query}
              placeholder="Clave o nombre"
              onChange={(event) => setQuery(event.target.value)}
            />
            <button type="submit" disabled={searching}>
              {searching ? 'Buscando…' : 'Buscar'}
            </button>
          </form>
        )}

        {results.length > 0 && (
          <div className="subject-combobox">
            <label htmlFor="subject-select">Seleccionar materia</label>
            <select
              id="subject-select"
              value={selectedResultId}
              onChange={(event) => setSelectedResultId(event.target.value)}
            >
              <option value="">Elige una materia</option>
              {results.map((subject) => {
                const inCart = selected.some(
                  (item) => item.subjectId === subject.subjectId,
                );

                return (
                  <option
                    key={subject.subjectId}
                    value={subject.subjectId}
                    disabled={inCart}
                  >
                    {subject.clave} · {subject.materia}
                    {inCart ? ' (en el carrito)' : ''}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              className="button-action"
              disabled={
                !selectedResult ||
                selected.some(
                  (item) => item.subjectId === selectedResult.subjectId,
                )
              }
              onClick={() => void addSelected()}
            >
              Agregar seleccionada
            </button>
          </div>
        )}

        {searched && results.length === 0 && (
          <p className="empty-state">No encontramos materias con ese criterio.</p>
        )}

        {results.length > 0 && (
          <ul className="search-results">
            {results.map((subject) => {
              const inCart = selected.some(
                (item) => item.subjectId === subject.subjectId,
              );

              return (
                <li key={subject.subjectId} className="search-result">
                  <div>
                    <span className="subject-clave">{subject.clave}</span>{' '}
                    <span className="subject-materia">{subject.materia}</span>
                    {subject.creditos !== null && (
                      <span className="subject-creditos">
                        {' '}
                        · {subject.creditos} créditos
                      </span>
                    )}
                    {subject.profesores.length > 0 && (
                      <p className="search-professors">
                        Profesores:{' '}
                        {subject.profesores
                          .map((professor) => professor.nombre)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="button-action"
                    aria-label={`Agregar ${subject.materia}`}
                    disabled={inCart || savingId === subject.subjectId}
                    onClick={() => void add(subject)}
                  >
                    {inCart ? 'En el carrito' : 'Agregar'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="cart-title">
        <h2 id="cart-title">Mi carrito</h2>

        {selected.length === 0 ? (
          <p>Aún no has agregado materias.</p>
        ) : (
          <ul className="cart-list">
            {selected.map((subject) => (
              <li key={subject.subjectId} className="cart-item">
                <div>
                  <span className="subject-clave">{subject.clave}</span>{' '}
                  <span className="subject-materia">{subject.materia}</span>
                  {subject.creditos !== null && (
                    <span className="subject-creditos">
                      {' '}
                      · {subject.creditos} créditos
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="button-action"
                  aria-label={`Quitar ${subject.materia}`}
                  disabled={savingId === subject.subjectId}
                  onClick={() => void remove(subject)}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="exclusions-title">
        <h2 id="exclusions-title">Excluir profesores</h2>

        {selected.length === 0 ? (
          <p>Agrega materias al carrito para excluir profesores.</p>
        ) : (
          selected.map((subject) => {
            const professors = professorsFor(subject.subjectId);

            return (
              <div key={subject.subjectId} className="exclusion-group">
                <h3>
                  {subject.clave} · {subject.materia}
                </h3>

                {professors.length === 0 ? (
                  <p className="empty-state">
                    No hay profesores registrados para esta materia.
                  </p>
                ) : (
                  <ul className="professor-list">
                    {professors.map((professor) => {
                      const excluded = isExcluded(
                        subject.subjectId,
                        professor.professorId,
                      );
                      const savingKey = `${subject.subjectId}:${professor.professorId}`;

                      return (
                        <li
                          key={professor.professorId}
                          className={`professor ${
                            excluded ? 'excluded' : 'eligible'
                          }`}
                        >
                          <label>
                            <input
                              type="checkbox"
                              checked={excluded}
                              disabled={savingExclusionKey === savingKey}
                              aria-label={`${
                                excluded ? 'Habilitar' : 'Excluir'
                              } ${professor.nombre}`}
                              onChange={() =>
                                void toggleExclusion(
                                  subject.subjectId,
                                  professor,
                                  excluded,
                                )
                              }
                            />
                            <span>{professor.nombre}</span>
                          </label>
                          <span className="professor-status">
                            {excluded ? 'Excluido' : 'Elegible'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </section>

      <section aria-labelledby="shift-title">
        <h2 id="shift-title">Turno</h2>

        <div
          className="shift-options"
          role="radiogroup"
          aria-labelledby="shift-title"
        >
          {SHIFT_OPTIONS.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                name="shift"
                value={option.value}
                checked={shift === option.value}
                disabled={savingShift}
                onChange={() => void changeShift(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </section>
    </main>
  );
}
