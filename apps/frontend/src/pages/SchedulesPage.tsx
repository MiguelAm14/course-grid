import { useState } from 'react';
import type { ScheduleGenerationResponse } from '@course-grid/shared';
import { apiFetch } from '../lib/api';

/** Generates and displays non-overlapping schedule combinations. */
export function SchedulesPage() {
  const [result, setResult] = useState<ScheduleGenerationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate(): Promise<void> {
    setLoading(true);
    setError(null);

    try {
      const response = await apiFetch<ScheduleGenerationResponse>(
        '/schedules/generate',
        { method: 'POST' },
      );
      setResult(response);
    } catch {
      setError('No pudimos generar los horarios. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="schedules">
      <h1>Horarios</h1>
      <p className="tagline">
        Genera combinaciones sin empalmes a partir de tus preferencias.
      </p>

      <button
        type="button"
        className="button-action"
        disabled={loading}
        onClick={() => void generate()}
      >
        {loading ? 'Generando…' : 'Generar horarios'}
      </button>

      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}

      {result &&
        (result.total === 0 ? (
          <div className="empty-state" role="status">
            <p>{result.emptyReason ?? 'No hay combinaciones disponibles.'}</p>
            <p>Ajusta tus filtros o materias y vuelve a generar.</p>
          </div>
        ) : (
          <>
            <p className="schedule-summary">
              Mostrando {result.returned} de {result.total} combinaciones
              {result.truncated
                ? ' (ajusta tus filtros para ver más)'
                : ''}
              .
            </p>

            <ol className="schedule-list">
              {result.combinations.map((combination, index) => (
                <li key={combination.id} className="schedule-combination">
                  <h2>Combinación {index + 1}</h2>

                  <ul className="schedule-sections">
                    {combination.sections.map((section) => (
                      <li key={section.offeringId} className="schedule-section">
                        <div className="schedule-section-heading">
                          <span className="subject-clave">{section.clave}</span>{' '}
                          <span className="subject-materia">
                            {section.materia}
                          </span>
                          <span className="schedule-professor">
                            {' '}
                            · {section.profesor} · Sección {section.seccion}
                          </span>
                        </div>

                        <ul className="session-list">
                          {section.horarios.map((session, sessionIndex) => (
                            <li key={`${section.offeringId}-${sessionIndex}`}>
                              {session.dia} {session.horaInicio}–
                              {session.horaFin} · {session.salon}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </>
        ))}
    </main>
  );
}
