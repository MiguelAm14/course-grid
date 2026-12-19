import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type {
  SavedScheduleResponse,
  ScheduleGenerationResponse,
} from '@course-grid/shared';
import { BottomActionBar } from '../components/BottomActionBar';
import { BookmarkIcon, Button } from '../components/Button';
import { OptionStrip } from '../components/OptionStrip';
import { SubjectLegend } from '../components/SubjectLegend';
import { useToast } from '../components/toast-context';
import { WeekCalendar } from '../components/WeekCalendar';
import { useStudentData } from '../data/student-data-context';
import { apiFetch, ApiError } from '../lib/api';
import { markSchedulesViewed } from '../lib/flow-steps';
import {
  autoName,
  combinationSignature,
  formatDuration,
  freeTimeWords,
  formatHour,
  toFacts,
} from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import { useSubjectColors } from '../lib/subject-colors';
import { useNarrow } from '../lib/use-narrow';
import './SchedulesPage.css';

const TEXT_FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Weekly calendar of the generated combinations, with a strip to compare them. */
export function SchedulesPage() {
  const [searchParams] = useSearchParams();
  const savedId = searchParams.get('saved');
  const navigate = useNavigate();
  const { showToast } = useToast();
  const narrow = useNarrow();
  const { saved, loading, selectedCount, setSaved, refresh } = useStudentData();

  const [result, setResult] = useState<ScheduleGenerationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [allError, setAllError] = useState<string | null>(null);

  const preferencesReady = !loading.preferences;
  const savedReady = !loading.saved;
  const viewingSaved = savedId !== null;

  useEffect(() => {
    if (viewingSaved || !preferencesReady || selectedCount === 0) {
      return;
    }

    let active = true;

    apiFetch<ScheduleGenerationResponse>('/schedules/generate', { method: 'POST' })
      .then((response) => {
        if (!active) {
          return;
        }

        setResult(response);
        setIndex(0);

        if (response.combinations.length > 0) {
          markSchedulesViewed();
        }
      })
      .catch(() => {
        if (active) {
          setError('No pudimos generar los horarios. Inténtalo de nuevo.');
        }
      });

    return () => {
      active = false;
    };
  }, [viewingSaved, preferencesReady, selectedCount, attempt]);

  /** The API trims long results; this asks again for every combination. */
  async function loadAll(total: number): Promise<void> {
    setLoadingAll(true);
    setAllError(null);

    try {
      const everything = await apiFetch<ScheduleGenerationResponse>('/schedules/generate', {
        method: 'POST',
        body: JSON.stringify({ limit: total }),
      });
      setResult(everything);
    } catch {
      setAllError('No pudimos cargar todas las opciones. Inténtalo de nuevo.');
    } finally {
      setLoadingAll(false);
    }
  }

  const savedSchedule = viewingSaved
    ? (saved?.find((schedule) => schedule.id === savedId) ?? null)
    : null;

  const combinations = useMemo(() => result?.combinations ?? [], [result]);
  const current = combinations[index] ?? null;
  const sections: ViewSection[] = savedSchedule
    ? savedSchedule.sections
    : (current?.sections ?? []);

  const subjects = useMemo(() => {
    const all = savedSchedule ? savedSchedule.sections : combinations.flatMap((c) => c.sections);
    return all.map((section) => ({ subjectId: section.subjectId, clave: section.clave }));
  }, [savedSchedule, combinations]);
  const colors = useSubjectColors(subjects);

  const savedSignatures = useMemo(
    () =>
      new Set(
        (saved ?? []).map((schedule) =>
          combinationSignature(schedule.sections.map((section) => section.offeringId)),
        ),
      ),
    [saved],
  );
  const currentSignature = current
    ? combinationSignature(current.sections.map((section) => section.offeringId))
    : null;
  const isSaved = currentSignature !== null && savedSignatures.has(currentSignature);

  const move = useCallback(
    (step: number) =>
      setIndex((value) => Math.min(Math.max(value + step, 0), Math.max(combinations.length - 1, 0))),
    [combinations.length],
  );

  useEffect(() => {
    if (viewingSaved) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      if (target && (TEXT_FIELDS.has(target.tagName) || target.isContentEditable)) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        move(-1);
      } else if (event.key === 'ArrowRight') {
        move(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingSaved, move]);

  async function saveCurrent(): Promise<void> {
    if (!current || saving || isSaved) {
      return;
    }

    setSaving(true);

    try {
      const created = await apiFetch<SavedScheduleResponse>('/saved-schedules', {
        method: 'POST',
        body: JSON.stringify({
          name: autoName(toFacts(current.sections)),
          offeringIds: current.sections.map((section) => section.offeringId),
        }),
      });
      setSaved((list) => [created, ...list]);
      showToast({
        message: `Horario guardado: ${created.name}`,
        action: { label: 'Ver en Guardados', onClick: () => navigate('/saved-schedules') },
        undo: async () => {
          setSaved((list) => list.filter((schedule) => schedule.id !== created.id));

          try {
            await apiFetch<void>(`/saved-schedules/${created.id}`, { method: 'DELETE' });
          } catch {
            void refresh('saved');
            showToast({
              message: 'No pudimos deshacer el guardado. Revisa tus horarios guardados.',
              tone: 'error',
            });
          }
        },
      });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        void refresh('saved');
        showToast({ message: 'Ya guardaste esta combinación.' });
      } else {
        showToast({
          message: 'No pudimos guardar el horario. Inténtalo de nuevo.',
          tone: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  if (viewingSaved) {
    if (!savedReady) {
      return <p className="cg-schedules__note">Cargando…</p>;
    }

    if (!savedSchedule) {
      return (
        <section className="cg-schedules__empty">
          <h1>No encontramos ese horario</h1>
          <p>Puede que lo hayas eliminado.</p>
          <Link to="/saved-schedules">Volver a Guardados</Link>
        </section>
      );
    }
  } else if (!preferencesReady) {
    return <p className="cg-schedules__note">Cargando…</p>;
  } else if (selectedCount === 0) {
    return (
      <section className="cg-schedules__empty">
        <h1>Primero elige tus materias</h1>
        <p>Necesitamos saber qué materias quieres llevar para armar tus horarios.</p>
        <Link className="cg-button cg-button--primary" to="/preferences">
          Elegir materias
        </Link>
      </section>
    );
  } else if (error) {
    return (
      <section className="cg-schedules__empty">
        <h1>No pudimos generar los horarios</h1>
        <p role="alert">{error}</p>
        <Button
          variant="primary"
          onClick={() => {
            setError(null);
            setAttempt((value) => value + 1);
          }}
        >
          Intentar de nuevo
        </Button>
      </section>
    );
  } else if (!result) {
    return <p className="cg-schedules__note">Generando horarios…</p>;
  } else if (combinations.length === 0) {
    return (
      <section className="cg-schedules__empty">
        <h1>No hay combinaciones posibles</h1>
        <p role="status">{result.emptyReason ?? 'No hay combinaciones disponibles.'}</p>
        <p>Ajusta tus materias, tus profesores o el turno y vuelve a revisar.</p>
        <Link className="cg-button cg-button--primary" to="/preferences">
          Ajustar selección
        </Link>
      </section>
    );
  }

  const facts = toFacts(sections);
  const title = savedSchedule
    ? savedSchedule.name
    : `Opción ${index + 1} de ${result?.total ?? combinations.length}`;

  return (
    <div className="cg-schedules">
      <header className="cg-schedules__header">
        <div>
          <h1>{title}</h1>
          <p className="cg-schedules__facts">
            {facts.entryMin !== null && facts.exitMin !== null ? (
              <>
                <span>
                  Entras a las <strong>{formatHour(facts.entryMin)}</strong>
                </span>
                <span>
                  Sales a las <strong>{formatHour(facts.exitMin)}</strong>
                </span>
                <span>
                  {facts.freeMinutesWeekly === 0 ? (
                    <strong>Sin huecos</strong>
                  ) : (
                    <>
                      <strong>{formatDuration(facts.freeMinutesWeekly)}</strong>{' '}
                      {freeTimeWords(facts.freeMinutesWeekly)}
                    </>
                  )}
                </span>
              </>
            ) : (
              'Sin clases'
            )}
          </p>
        </div>

        {savedSchedule ? (
          <Link to="/saved-schedules" className="cg-schedules__back">
            Volver a Guardados
          </Link>
        ) : (
          <BottomActionBar>
            {isSaved ? (
              <Button variant="saved" aria-pressed="true">
                Guardado
              </Button>
            ) : (
              <Button
                icon={<BookmarkIcon />}
                disabled={saving}
                onClick={() => void saveCurrent()}
              >
                {saving ? 'Guardando…' : 'Guardar'}
              </Button>
            )}
          </BottomActionBar>
        )}
      </header>

      {!savedSchedule && result?.truncated && (
        <div className="cg-schedules__note" role="status">
          <p>
            Mostramos las primeras {result.returned} de {result.total} combinaciones.
          </p>
          <Button
            variant="secondary"
            disabled={loadingAll}
            onClick={() => void loadAll(result.total)}
          >
            {loadingAll ? 'Cargando…' : `Ver las ${result.total}`}
          </Button>
          {allError && <p className="cg-schedules__note-error" role="alert">{allError}</p>}
        </div>
      )}

      {!savedSchedule && (
        <OptionStrip
          combinations={combinations}
          currentIndex={index}
          savedSignatures={savedSignatures}
          colors={colors}
          onSelect={setIndex}
        />
      )}

      <div className="cg-schedules__body">
        <WeekCalendar
          sections={sections}
          colors={colors}
          highlightedSubjectId={highlighted}
          onSubjectFocus={setHighlighted}
          singleDay={narrow}
          label={title}
        />
        <SubjectLegend
          sections={sections}
          colors={colors}
          highlightedSubjectId={highlighted}
          onSubjectFocus={setHighlighted}
        />
      </div>

    </div>
  );
}
