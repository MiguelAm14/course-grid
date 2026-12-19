import type { ScheduleOverlap } from '@course-grid/shared';
import { overlapDetails } from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import './OverlapMark.css';

/** Two overlapping squares: the mark of an option that uses overlap. */
export function OverlapIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      <rect x="1.75" y="1.75" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="6.25" y="6.25" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** «Con empalme» (FR-032). `compact` reads «Empalme», for the option strip. */
export function OverlapChip({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`cg-overlap-chip${compact ? ' cg-overlap-chip--compact' : ''}`}>
      <OverlapIcon size={compact ? 12 : 14} />
      {compact ? 'Empalme' : 'Con empalme'}
    </span>
  );
}

/** One line per overlap: which subject loses time, when and to which (FR-021). */
export function OverlapDetails({
  overlaps,
  sections,
}: {
  overlaps: ScheduleOverlap[];
  sections: Array<Pick<ViewSection, 'subjectId' | 'materia'>>;
}) {
  if (overlaps.length === 0) {
    return null;
  }

  return (
    <ul className="cg-overlap-details">
      {overlapDetails(overlaps, sections).map((detail) => (
        <li key={detail.key}>
          <OverlapIcon />
          <span>
            {detail.when}: <strong>{detail.materia}</strong> {detail.loss}.
          </span>
        </li>
      ))}
    </ul>
  );
}
