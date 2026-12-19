import { Link } from 'react-router-dom';
import { formatPersonName, sectionRooms, sectionTimes } from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import './SubjectLegend.css';

export interface SubjectLegendProps {
  sections: ViewSection[];
  colors: Record<string, number>;
  highlightedSubjectId: string | null;
  onSubjectFocus: (subjectId: string | null) => void;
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
              <th scope="col">Clave</th>
              <th scope="col">Materia</th>
              <th scope="col">Profesor</th>
              <th scope="col">Grupo</th>
              <th scope="col">Horario</th>
              <th scope="col">Salón</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((section) => {
              const active = highlightedSubjectId === section.subjectId;

              return (
                <tr
                  key={section.offeringId}
                  className={`cg-hl-${colors[section.subjectId] ?? 0}${active ? ' is-active' : ''}`}
                  onMouseEnter={() => onSubjectFocus(section.subjectId)}
                  onMouseLeave={() => onSubjectFocus(null)}
                >
                  <td className="cg-legend__key">
                    <span className="cg-swatch" aria-hidden="true" />
                    {section.clave}
                  </td>
                  <th scope="row" className="cg-legend__name">
                    {section.materia}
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
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
