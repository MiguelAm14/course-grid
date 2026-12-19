import { dayIndex, toMinutes } from '../lib/schedule-view';
import type { PreviewRange, ViewSection } from '../lib/schedule-view';
import './SchedulePreview.css';

export interface SchedulePreviewProps {
  sections: ViewSection[];
  colors: Record<string, number>;
  /**
   * Hours and days to draw. Thumbnails shown side by side share one range (see
   * `toPreviewRange`) so they measure the same and a later exit shows lower.
   */
  range?: PreviewRange | null;
}

/**
 * Thumbnail of a combination: one small cell per hour and day, coloured by
 * subject. Empty cells are free hours. Decorative; the button around it carries
 * the accessible name.
 */
export function SchedulePreview({ sections, colors, range = null }: SchedulePreviewProps) {
  const entries = sections.flatMap((section) =>
    section.horarios.map((slot) => ({
      subjectId: section.subjectId,
      day: dayIndex(slot.dia),
      start: toMinutes(slot.horaInicio),
      end: toMinutes(slot.horaFin),
    })),
  );

  if (entries.length === 0) {
    return null;
  }

  const firstHour =
    range?.firstHour ?? Math.floor(Math.min(...entries.map((entry) => entry.start)) / 60);
  const lastHour =
    range?.lastHour ?? Math.ceil(Math.max(...entries.map((entry) => entry.end)) / 60);
  const days = range?.days ?? Math.max(5, Math.max(...entries.map((entry) => entry.day)) + 1);
  const rows = Array.from({ length: lastHour - firstHour }, (_, index) => firstHour + index);

  return (
    <div
      className="cg-preview"
      style={{ gridTemplateColumns: `repeat(${days}, 1fr)` }}
      aria-hidden="true"
    >
      {rows.flatMap((hour) =>
        Array.from({ length: days }, (_, day) => {
          const entry = entries.find(
            (item) => item.day === day && item.start < (hour + 1) * 60 && item.end > hour * 60,
          );

          return (
            <span
              key={`${hour}-${day}`}
              className={`cg-preview__cell${entry ? ` is-filled cg-hl-${colors[entry.subjectId] ?? 0}` : ''}`}
            />
          );
        }),
      )}
    </div>
  );
}
