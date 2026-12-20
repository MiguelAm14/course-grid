import { Link, useNavigate } from 'react-router-dom';
import type { RenameScheduleRequest, SavedScheduleResponse } from '@course-grid/shared';
import { SavedScheduleCard } from '../components/SavedScheduleCard';
import { useToast } from '../components/toast-context';
import { LoadingLine } from '../components/LoadingLine';
import { useStudentData } from '../data/student-data-context';
import { apiFetch } from '../lib/api';
import { useSubjectColors } from '../lib/subject-colors';
import './SavedSchedulesPage.css';

function newestFirst(a: SavedScheduleResponse, b: SavedScheduleResponse): number {
  return b.createdAt.localeCompare(a.createdAt);
}

/** The student's saved schedules: rename, delete with undo, stale-group alerts. */
export function SavedSchedulesPage() {
  const { saved, loading, errors, setSaved } = useStudentData();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const colors = useSubjectColors(
    (saved ?? []).flatMap((schedule) => schedule.sections),
  );

  async function rename(id: string, name: string): Promise<void> {
    const updated = await apiFetch<SavedScheduleResponse>(`/saved-schedules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name } satisfies RenameScheduleRequest),
    });

    setSaved((current) =>
      current.map((schedule) =>
        schedule.id === id ? { ...schedule, name: updated.name } : schedule,
      ),
    );
  }

  function restore(schedule: SavedScheduleResponse): void {
    setSaved((current) =>
      current.some((item) => item.id === schedule.id)
        ? current
        : [...current, schedule].sort(newestFirst),
    );
  }

  /** Hides the card now; the DELETE goes out when the notice expires (R8). */
  function remove(schedule: SavedScheduleResponse): void {
    setSaved((current) => current.filter((item) => item.id !== schedule.id));

    showToast({
      message: `Eliminaste «${schedule.name}».`,
      undo: () => restore(schedule),
      onExpire: async () => {
        try {
          await apiFetch<void>(`/saved-schedules/${schedule.id}`, {
            method: 'DELETE',
            keepalive: true,
          });
        } catch {
          restore(schedule);
          showToast({
            message: `No pudimos eliminar «${schedule.name}». Inténtalo de nuevo.`,
            tone: 'error',
          });
        }
      },
    });
  }

  if (loading.saved && saved === null) {
    return <LoadingLine label="Cargando tus horarios guardados…" />;
  }

  if (saved === null) {
    return (
      <p role="alert" className="cg-saved__error">
        {errors.saved ?? 'No pudimos cargar tus horarios. Inténtalo de nuevo.'}
      </p>
    );
  }

  return (
    <div className="cg-saved">
      <header>
        <h1>
          {saved.length === 1 ? '1 horario guardado' : `${saved.length} horarios guardados`}
        </h1>
        <p className="cg-saved__lead">
          Te avisamos si algún grupo deja de estar en la oferta del portal.
        </p>
      </header>

      {saved.length === 0 ? (
        <div className="cg-saved__empty">
          <p>Aún no tienes horarios guardados.</p>
          <Link className="cg-button cg-button--primary" to="/schedules">
            Ir a Horarios
          </Link>
        </div>
      ) : (
        <ul className="cg-saved__grid">
          {saved.map((schedule) => (
            <li key={schedule.id}>
              <SavedScheduleCard
                schedule={schedule}
                colors={colors}
                onRename={(name) => rename(schedule.id, name)}
                onDelete={() => remove(schedule)}
                onSearchOther={() => navigate('/schedules')}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
