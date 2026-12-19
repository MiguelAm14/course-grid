import { Link } from 'react-router-dom';
import type { ScheduleOverlap } from '@course-grid/shared';
import {
  formatPersonName,
  sectionRooms,
  sectionTimes,
  subjectOverlapNote,
} from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import { OverlapIcon } from './OverlapMark';
import { SubjectMenu } from './SubjectMenu';
import './SubjectLegend.css';

/** A generated section names its professor by id; a saved one does not. */
export type LegendSection = ViewSection & { professorId?: string };

/** What the «···» menu of each subject can do in a generated option. */
export interface LegendActions {
  pinnedOfferingIds: ReadonlySet<string>;
  overlapSubjectIds: ReadonlySet<string>;
  onPin: (section: LegendSection) => void;
  onUnpin: (section: LegendSection) => void;
  onExclude: (section: LegendSection & { professorId: string }) => void;
  onDrop: (section: LegendSection) => void;
  onToggleOverlap: (section: LegendSection, checked: boolean) => void;
}

export interface SubjectLegendProps {
  sections: LegendSection[];
  colors: Record<string, number>;
  highlightedSubjectId: string | null;
  onSubjectFocus: (subjectId: string | null) => void;
  /** Without it (a saved schedule) the table has no menus. */
  actions?: LegendActions;
  /** A subject that loses time to an allowed overlap says so under its name. */
  overlaps?: ScheduleOverlap[];
}

function PinIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M6 2h4l-.6 4.2L12 8.5H4l2.6-2.3zM8 8.5V14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Lines({ lines }: { lines: string[] }) {
  if (lines.length === 0) {
    return <>—</>;
  }

  return (
    <>
      {lines.map((line) => (
        <span key={line} className="cg-legend__line">
          {line}
        </span>
      ))}
    </>
  );
}

/**
 * Table of a schedule's subjects under the calendar, synced with it (FR-028,
 * FR-030). Times and rooms are always visible, so nothing hides behind hover.
 */
export function SubjectLegend({
  sections,
  colors,
  highlightedSubjectId,
  onSubjectFocus,
  actions,
  overlaps = [],
}: SubjectLegendProps) {
  return (
    <section className="cg-legend" aria-label="Materias de esta opción">
      <div className="cg-legend__head">
        <h2 className="cg-legend__title">Materias y profesores</h2>
        <Link className="cg-button cg-button--secondary cg-legend__edit" to="/preferences">
          Editar materias
        </Link>
      </div>

      <div className="cg-legend__scroll">
        <table className="cg-legend__table">
          <thead>
            <tr>
              <th scope="col">Materia</th>
              <th scope="col">Profesor</th>
              <th scope="col">Grupo</th>
              <th scope="col">Horario</th>
              <th scope="col">Salón</th>
              {actions && (
                <th scope="col">
                  <span className="cg-visually-hidden">Acciones</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {sections.map((section) => {
              const active = highlightedSubjectId === section.subjectId;
              const pinned = actions?.pinnedOfferingIds.has(section.offeringId) ?? false;
              const professorId = section.professorId;
              const overlapNote = subjectOverlapNote(section.subjectId, overlaps);

              return (
                <tr
                  key={section.offeringId}
                  className={`cg-hl-${colors[section.subjectId] ?? 0}${active ? ' is-active' : ''}`}
                  onMouseEnter={() => onSubjectFocus(section.subjectId)}
                  onMouseLeave={() => onSubjectFocus(null)}
                >
                  <th scope="row" className="cg-legend__name">
                    <span className="cg-legend__subject">
                      <span className="cg-swatch" aria-hidden="true" />
                      <span className="cg-legend__subject-text">
                        {section.materia}
                        <span className="cg-legend__key">
                          {section.clave}
                          {pinned && (
                            <span className="cg-legend__pinned">
                              <PinIcon />
                              Grupo fijo
                            </span>
                          )}
                        </span>
                        {overlapNote && (
                          <span className="cg-legend__overlap">
                            <OverlapIcon size={13} />
                            {overlapNote}
                          </span>
                        )}
                      </span>
                    </span>
                  </th>
                  <td className="cg-legend__prof" data-label="Profesor">
                    {formatPersonName(section.profesor)}
                  </td>
                  <td className="cg-legend__group" data-label="Grupo">
                    {section.seccion}
                  </td>
                  <td className="cg-legend__time" data-label="Horario">
                    <Lines lines={sectionTimes(section)} />
                  </td>
                  <td className="cg-legend__room" data-label="Salón">
                    <Lines lines={sectionRooms(section)} />
                  </td>
                  {actions && (
                    <td className="cg-legend__actions">
                      <SubjectMenu
                        materia={section.materia}
                        seccion={section.seccion}
                        profesor={section.profesor}
                        pinned={pinned}
                        overlap={actions.overlapSubjectIds.has(section.subjectId)}
                        onPin={() => actions.onPin(section)}
                        onUnpin={() => actions.onUnpin(section)}
                        onExclude={
                          professorId
                            ? () => actions.onExclude({ ...section, professorId })
                            : undefined
                        }
                        onDrop={() => actions.onDrop(section)}
                        onToggleOverlap={(checked) => actions.onToggleOverlap(section, checked)}
                      />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
