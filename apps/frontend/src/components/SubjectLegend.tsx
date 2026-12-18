import { Link } from 'react-router-dom';
import { barDetail, toBars } from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import './SubjectLegend.css';

export interface SubjectLegendProps {
  sections: ViewSection[];
  colors: Record<string, number>;
  highlightedSubjectId: string | null;
  onSubjectFocus: (subjectId: string | null) => void;
}

/** Side list of a schedule's subjects, synced with the calendar (FR-028, FR-030). */
export function SubjectLegend({
  sections,
  colors,
  highlightedSubjectId,
  onSubjectFocus,
}: SubjectLegendProps) {
  const bars = toBars(sections);

  return (
    <section className="cg-legend" aria-label="Materias de esta opción">
      <h2 className="cg-legend__title">Materias y profesores</h2>
      <ul>
        {sections.map((section) => {
          const active = highlightedSubjectId === section.subjectId;
          const sectionBars = bars.filter((bar) => bar.offeringId === section.offeringId);

          return (
            <li
              key={section.offeringId}
              className={`cg-legend__item cg-hl-${colors[section.subjectId] ?? 0}${active ? ' is-active' : ''}`}
              onMouseEnter={() => onSubjectFocus(section.subjectId)}
              onMouseLeave={() => onSubjectFocus(null)}
            >
              <span className="cg-swatch" aria-hidden="true" />
              <div>
                <p className="cg-legend__name">{section.materia}</p>
                <p className="cg-legend__meta">
                  {section.profesor}, grupo {section.seccion}
                </p>
                {active && (
                  <ul className="cg-legend__detail">
                    {sectionBars.map((bar) => (
                      <li key={bar.key}>{barDetail(bar)}</li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Link className="cg-button cg-button--secondary cg-legend__edit" to="/preferences">
        Editar materias
      </Link>
    </section>
  );
}
