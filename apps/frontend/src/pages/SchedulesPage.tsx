import { useState } from 'react';
import type {
  SavedScheduleResponse,
  ScheduleCombination,
  ScheduleGenerationResponse,
} from '@course-grid/shared';
import { apiFetch, ApiError } from '../lib/api';

/** Generates and displays non-overlapping schedule combinations. */
export function SchedulesPage() {
  const [result, setResult] = useState<ScheduleGenerationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduleName, setScheduleName] = useState('Mi horario');
  const [savingCombinationId, setSavingCombinationId] = useState<string | null>(
    null,
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  async function generate(): Promise<void> {
    setLoading(true);
    setError(null);
    setSaveMessage(null);
    setSaveError(null);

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

  async function saveCombination(
    combination: ScheduleCombination,
  ): Promise<void> {
    setSavingCombinationId(combination.id);
    setSaveError(null);
    setSaveMessage(null);

    try {
      await apiFetch<SavedScheduleResponse>('/saved-schedules', {
        method: 'POST',
        body: JSON.stringify({
          name: scheduleName.trim() || 'Mi horario',
          offeringIds: combination.sections.map(
            (section) => section.offeringId,
          ),
        }),
      });
      setSaveMessage('Horario guardado.');
    } catch (caught) {
      setSaveError(
        caught instanceof ApiError && caught.status === 409
          ? 'Ya guardaste esta combinación.'
          : 'No pudimos guardar el horario. Inténtalo de nuevo.',
      );
    } finally {
      setSavingCombinationId(null);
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

            <div className="schedule-save">
              <label htmlFor="schedule-name">Nombre del horario</label>
              <input
                id="schedule-name"
                type="text"
                value={scheduleName}
                onChange={(event) => setScheduleName(event.target.value)}
              />
            </div>

            {saveMessage && (
              <p role="status" className="success-banner">
                {saveMessage}
              </p>
            )}

            {saveError && (
              <p role="alert" className="error-banner">
                {saveError}
              </p>
            )}

            <ol className="schedule-list">
              {result.combinations.map((combination, index) => (
                <li key={combination.id} className="schedule-combination">
                  <div className="schedule-combination-header">
                    <h2>Combinación {index + 1}</h2>
                    <button
                      type="button"
                      className="button-action"
                      aria-label={`Guardar combinación ${index + 1}`}
                      disabled={savingCombinationId !== null}
                      onClick={() => void saveCombination(combination)}
                    >
                      {savingCombinationId === combination.id
                        ? 'Guardando…'
                        : 'Guardar'}
                    </button>
                  </div>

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
