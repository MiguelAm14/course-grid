import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { WeekCalendar } from '../components/WeekCalendar';
import { useStudentData } from '../data/student-data-context';
import { computeFlowSteps, hasViewedSchedules } from '../lib/flow-steps';
import type { FlowStepId } from '../lib/flow-steps';
import { formatFreeTime, toFacts } from '../lib/schedule-view';
import { rangePhrase } from '../lib/hour-range';
import { useSubjectColors } from '../lib/subject-colors';
import { BookmarkIcon } from '../components/Button';
import { LoadingLine } from '../components/LoadingLine';
import { PlanEmptyNotice } from '../components/PlanEmptyNotice';
import { formatPlanName } from '../lib/plan-names';
import './HomePage.css';

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' });
const dayFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' });

function offerText(
  career: string | null,
  lastSuccessAt: string | null | undefined,
): string {
  if (!lastSuccessAt) {
    return 'Todavía no hay una actualización de la oferta del portal.';
  }

  const date = new Date(lastSuccessAt);

  if (date.toDateString() === new Date().toDateString()) {
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${offerOf(career)} actualizada hoy a las ${date.getHours()}:${minutes}.`;
  }

  return `${offerOf(career)} actualizada el ${dateFormat.format(date)}.`;
}

/** «Oferta de Ingeniería Industrial», or the generic text without a career. */
function offerOf(career: string | null): string {
  return career ? `Oferta de ${career}` : 'Oferta del portal';
}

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
    return <LoadingLine label="Cargando tu resumen…" />;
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
        ? `${plural(selectedCount, 'materia', 'materias')}, ${rangePhrase(preferences?.hours ?? { desde: null, hasta: null })}${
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

  const careerName = plan ? formatPlanName(plan.name, plan.code) : null;
  const offer = offerText(careerName, plan?.lastSuccessAt);
  const inactiveCount = (saved ?? []).filter((schedule) =>
    schedule.sections.some((section) => !section.isActive),
  ).length;
  const summary = allDone && latest !== null;
  const latestFacts = latest ? toFacts(latest.sections) : null;
  const latestFree = latestFacts ? formatFreeTime(latestFacts.freeMinutesWeekly) : '';

  return (
    <div className="cg-home">
      {hasInactiveSaved && (
        <div role="alert" className="cg-home__alert">
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M10 6v5M10 13.5v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <p>
            <strong>La oferta del portal cambió.</strong>{' '}
            {inactiveCount === 1
              ? '1 de tus horarios guardados tiene un grupo que ya no existe.'
              : `${inactiveCount} de tus horarios guardados tienen un grupo que ya no existe.`}
          </p>
          <Link to="/saved-schedules" className="cg-button cg-button--secondary">
            Revisar guardados
          </Link>
        </div>
      )}

      {plan && plan.activeOfferings === 0 && (
        <div className="cg-home__notice">
          <PlanEmptyNotice plan={plan} />
        </div>
      )}

      <section aria-labelledby="home-title" className="cg-home__main">
        {careerName && <p className="cg-home__eyebrow">{careerName}</p>}
        <h1 id="home-title">{summary ? 'Todo listo para tu próximo semestre' : 'Tu próximo semestre'}</h1>
        <p className="cg-home__lead">
          {summary
            ? 'Puedes regresar a cualquier paso si algo cambia.'
            : 'Sigue los pasos en orden. Puedes volver a cualquiera cuando cambie algo.'}
        </p>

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

      {summary && latest ? (
        <aside aria-labelledby="latest-title" className="cg-home__aside">
          <h2 id="latest-title">Último horario guardado</h2>
          <WeekCalendar
            sections={latest.sections}
            colors={colors}
            variant="mini"
            label={`Horario ${latest.name}`}
          />
          <p className="cg-home__latest-name">
            <span className="cg-home__bookmark">
              <BookmarkIcon filled />
            </span>
            {latest.name}
          </p>
          <p className="cg-home__latest-meta">
            {latestFree.charAt(0).toUpperCase() + latestFree.slice(1)}. Guardado el{' '}
            {dayFormat.format(new Date(latest.createdAt))}.
          </p>
          <div className="cg-home__latest-actions">
            <Link
              to={`/schedules?saved=${encodeURIComponent(latest.id)}`}
              className="cg-button cg-button--secondary"
            >
              Ver horario
            </Link>
            <Link to="/saved-schedules" className="cg-button cg-button--secondary">
              Ver guardados
            </Link>
          </div>
        </aside>
      ) : (
        selected.length > 0 && (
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
        )
      )}
    </div>
  );
}
