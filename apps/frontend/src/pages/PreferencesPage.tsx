import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  CatalogPlanSummary,
  PreferencesResponse,
  SelectedSubject,
  SelectionResponse,
  SubjectSearchResponse,
  SubjectSearchResult,
} from '@course-grid/shared';
import { apiFetch } from '../lib/api';

function byClave(a: { clave: string }, b: { clave: string }): number {
  return a.clave.localeCompare(b.clave);
}

/** Cart and subject search for the next semester. */
export function PreferencesPage() {
  const [plan, setPlan] = useState<CatalogPlanSummary | null>(null);
  const [selected, setSelected] = useState<SelectedSubject[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SubjectSearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [plans, preferences] = await Promise.all([
          apiFetch<CatalogPlanSummary[]>('/catalog/plans'),
          apiFetch<PreferencesResponse>('/preferences'),
        ]);

        if (!active) {
          return;
        }

        setPlan(plans[0] ?? null);
        setSelected([...preferences.selectedSubjects]);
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
    </main>
  );
}
