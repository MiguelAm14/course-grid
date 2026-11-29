import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  SavedScheduleResponse,
  SavedScheduleSection,
} from '@course-grid/shared';
import { apiFetch } from '../lib/api';

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

interface WeekSession {
  section: SavedScheduleSection;
  dia: string;
  horaInicio: string;
  horaFin: string;
  salon: string;
}

function WeeklyGrid({ schedule }: { schedule: SavedScheduleResponse }) {
  const sessions: WeekSession[] = schedule.sections.flatMap((section) =>
    section.horarios.map((session) => ({ section, ...session })),
  );

  return (
    <div className="week-grid">
      {DAYS.map((day) => {
        const daySessions = sessions
          .filter((session) => session.dia === day)
          .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));

        return (
          <div key={day} className="week-day">
            <h4>{day}</h4>
            {daySessions.length === 0 ? (
              <p className="week-empty">—</p>
            ) : (
              <ul>
                {daySessions.map((session, index) => (
                  <li
                    key={`${session.section.offeringId}-${index}`}
                    className={
                      session.section.isActive
                        ? 'week-session'
                        : 'week-session inactive'
                    }
                  >
                    <strong>
                      {session.horaInicio}–{session.horaFin}
                    </strong>
                    <span>
                      {session.section.clave} · {session.section.materia}
                    </span>
                    <span className="week-room">{session.salon}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Lists the student's saved schedules with a weekly grid per schedule. */
export function SavedSchedulesPage() {
  const [schedules, setSchedules] = useState<SavedScheduleResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    apiFetch<SavedScheduleResponse[]>('/saved-schedules')
      .then((response) => {
        if (active) {
          setSchedules(response);
        }
      })
      .catch(() => {
        if (active) {
          setError('No pudimos cargar tus horarios. Inténtalo de nuevo.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function removeSchedule(
    schedule: SavedScheduleResponse,
  ): Promise<void> {
    const previous = schedules;

    setSchedules(schedules.filter((item) => item.id !== schedule.id));
    setDeletingId(schedule.id);
    setDeleteError(null);

    try {
      await apiFetch<void>(`/saved-schedules/${schedule.id}`, {
        method: 'DELETE',
      });
    } catch {
      setSchedules(previous);
      setDeleteError('No pudimos eliminar el horario. Inténtalo de nuevo.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="saved-schedules">
      <h1>Mis Horarios</h1>

      {deleteError && (
        <p role="alert" className="error-banner">
          {deleteError}
        </p>
      )}

      {loading ? (
        <p className="loading">Cargando…</p>
      ) : error ? (
        <p role="alert" className="error-banner">
          {error}
        </p>
      ) : schedules.length === 0 ? (
        <div className="empty-state" role="status">
          <p>Aún no tienes horarios guardados.</p>
          <p>
            <Link to="/schedules">Generar horarios</Link>
          </p>
        </div>
      ) : (
        <ul className="saved-schedule-list">
          {schedules.map((schedule) => (
            <li key={schedule.id} className="saved-schedule">
              <div className="saved-schedule-header">
                <div>
                  <h2>{schedule.name}</h2>
                  <span className="saved-date">
                    {new Date(schedule.createdAt).toLocaleDateString('es-MX')}
                  </span>
                </div>
                <button
                  type="button"
                  className="button-danger"
                  aria-label={`Eliminar ${schedule.name}`}
                  disabled={deletingId === schedule.id}
                  onClick={() => void removeSchedule(schedule)}
                >
                  {deletingId === schedule.id ? 'Eliminando…' : 'Eliminar'}
                </button>
              </div>

              <WeeklyGrid schedule={schedule} />

              <ul className="saved-sections">
                {schedule.sections.map((section) => (
                  <li key={section.offeringId} className="saved-section">
                    <span className="subject-clave">{section.clave}</span>{' '}
                    <span className="subject-materia">{section.materia}</span>
                    <span className="schedule-professor">
                      {' '}
                      · {section.profesor} · Sección {section.seccion}
                    </span>
                    {!section.isActive && (
                      <span className="inactive-warning">
                        {' '}
                        · Oferta inactiva
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
