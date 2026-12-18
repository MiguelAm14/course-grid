import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { WeekCalendar } from '../components/WeekCalendar';
import { useStudentData } from '../data/student-data-context';
import { computeFlowSteps, hasViewedSchedules } from '../lib/flow-steps';
import type { FlowStepId } from '../lib/flow-steps';
import { useSubjectColors } from '../lib/subject-colors';
import './HomePage.css';

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' });

const STEP_TEXT: Record<
  FlowStepId,
  { title: string; to: string; action: string; revisit: string }
> = {
  progress: { title: 'Marca tu avance', to: '/progress', action: 'Marcar mi avance', revisit: 'Actualizar' },
  subjects: { title: 'Elige tus materias', to: '/preferences', action: 'Elegir materias', revisit: 'Editar' },
  schedules: { title: 'Revisa tus horarios', to: '/schedules', action: 'Ver horarios', revisit: 'Ver horarios' },
  saved: { title: 'Guarda tus favoritos', to: '/saved-schedules', action: 'Ver guardados', revisit: 'Ver guardados' },
};

const STATE_LABEL = { done: 'Listo', current: 'Siguiente paso', pending: 'Pendiente' } as const;

const SHIFT_TEXT = {
  ANY: 'cualquier turno',
  MORNING: 'turno matutino',
  AFTERNOON: 'turno vespertino',
} as const;

function StepMarker({ state, number }: { state: 'done' | 'current' | 'pending'; number: number }) {
  return (
    <span className={`cg-steps__marker is-${state}`} aria-hidden="true">
      {state === 'done' ? (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12l5 5 9-10" />
        </svg>
      ) : (
        number
      )}
    </span>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Inicio: where the student stands in the flow and what to do next. */
export function HomePage() {
  const {
    plan,
    progress,
    preferences,
    saved,
    loading,
    approvedCount,
    selectedCount,
    savedCount,
    hasInactiveSaved,
  } = useStudentData();
  const { steps, allDone } = computeFlowSteps({
    approvedCount,
    selectedCount,
    savedCount,
    schedulesViewed: hasViewedSchedules(),
  });

  const latest = useMemo(
    () =>
      [...(saved ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null,
    [saved],
  );
  const colors = useSubjectColors(latest?.sections ?? []);
  const selected = preferences?.selectedSubjects ?? [];
  const selectionColors = useSubjectColors(selected);

  if (loading.preferences || loading.saved || loading.progress) {
    return <p className="cg-loading">Cargando…</p>;
  }

  const excludedCount = (preferences?.exclusions ?? []).reduce(
    (total, entry) => total + entry.profesores.length,
    0,
  );

  const detail: Record<FlowStepId, string> = {
    progress:
      approvedCount > 0
        ? `${approvedCount} de ${plural(progress?.length ?? approvedCount, 'materia aprobada', 'materias aprobadas')}.`
        : 'Aún no marcas materias aprobadas.',
    subjects:
      selectedCount > 0
        ? `${plural(selectedCount, 'materia', 'materias')}, ${SHIFT_TEXT[preferences?.shift ?? 'ANY']}${
            excludedCount > 0
              ? `, ${plural(excludedCount, 'profesor excluido', 'profesores excluidos')}`
              : ''
          }.`
        : 'Aún no eliges materias.',
    schedules:
      steps.find((step) => step.id === 'schedules')?.complete
        ? 'Ya revisaste combinaciones.'
        : 'Genera combinaciones sin empalmes.',
    saved:
      savedCount > 0
        ? `${plural(savedCount, 'horario guardado', 'horarios guardados')}.`
        : 'Aún no guardas ningún horario.',
  };

  const offer = plan?.lastSuccessAt
    ? `Oferta del portal actualizada el ${dateFormat.format(new Date(plan.lastSuccessAt))}.`
    : 'Todavía no hay una actualización de la oferta del portal.';

  return (
    <div className="cg-home">
      <section aria-labelledby="home-title" className="cg-home__main">
        <h1 id="home-title">Tu próximo semestre</h1>
        <p className="cg-home__lead">
          Sigue los pasos en orden. Puedes volver a cualquiera cuando cambie algo.
        </p>

        {hasInactiveSaved && (
          <p role="alert" className="cg-home__alert">
            La oferta del portal cambió y algún grupo de tus horarios guardados ya no está.{' '}
            <Link to="/saved-schedules">Revisar mis guardados</Link>
          </p>
        )}

        {allDone && latest && (
          <section className="cg-home__summary" aria-labelledby="summary-title">
            <div>
              <h2 id="summary-title">Todo listo para tu próximo semestre</h2>
              <p>Tu último horario guardado: {latest.name}.</p>
              <Link to="/saved-schedules" className="cg-button cg-button--secondary">
                Ver mis guardados
              </Link>
            </div>
            <WeekCalendar
              sections={latest.sections}
              colors={colors}
              variant="mini"
              label={`Horario ${latest.name}`}
            />
          </section>
        )}

        <ol className="cg-steps">
          {steps.map((step, index) => {
            const text = STEP_TEXT[step.id];

            return (
              <li key={step.id} className={`cg-steps__item is-${step.state}`}>
                <StepMarker state={step.state} number={index + 1} />
                <div className="cg-steps__body">
                  <span className="cg-visually-hidden">{STATE_LABEL[step.state]}</span>
                  <h2 className="cg-steps__title">{text.title}</h2>
                  <p className="cg-steps__detail">{detail[step.id]}</p>
                </div>
                {step.state === 'current' ? (
                  <Link
                    to={text.to}
                    className="cg-button cg-button--primary"
                    aria-label={`${text.action}: ${text.title}`}
                  >
                    {text.action}
                  </Link>
                ) : (
                  <Link
                    to={text.to}
                    className="cg-steps__link"
                    aria-label={`${step.state === 'done' ? text.revisit : text.action}: ${text.title}`}
                  >
                    {step.state === 'done' ? text.revisit : text.action}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>

        <p className="cg-home__offer">{offer}</p>
      </section>

      {selected.length > 0 && (
        <aside aria-labelledby="selection-title" className="cg-home__aside">
          <h2 id="selection-title">Tus materias</h2>
          <ul>
            {selected.map((subject) => (
              <li key={subject.subjectId} className={`cg-hl-${selectionColors[subject.subjectId] ?? 0}`}>
                <span className="cg-swatch" aria-hidden="true" />
                {subject.materia}
              </li>
            ))}
          </ul>
          <Link to="/preferences">Editar materias</Link>
        </aside>
      )}
    </div>
  );
}
