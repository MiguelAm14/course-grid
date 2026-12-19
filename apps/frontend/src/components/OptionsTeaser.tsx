import { useEffect, useState } from 'react';
import type { CourseSession } from '@course-grid/shared';
import { formatFreeTime, formatHour, toFacts, toPreviewRange } from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import { SchedulePreview } from './SchedulePreview';
import './OptionsTeaser.css';

type Day = CourseSession['dia'];

const MON_THU: Day[] = ['Lunes', 'Martes', 'Miércoles', 'Jueves'];
const MON_WED: Day[] = ['Lunes', 'Miércoles'];
const TUE_THU: Day[] = ['Martes', 'Jueves'];
const FRI: Day[] = ['Viernes'];

/** One subject meeting on `dias` from `start` to `end` (whole hours). */
function at(id: string, dias: Day[], start: number, end: number): ViewSection {
  const hour = (value: number) => `${String(value).padStart(2, '0')}:00`;

  return {
    offeringId: `${id}-${dias.join()}-${start}`,
    subjectId: id,
    clave: id,
    materia: id,
    seccion: 'A',
    profesor: '',
    horarios: dias.map((dia) => ({ dia, horaInicio: hour(start), horaFin: hour(end), salon: '' })),
  };
}

/** Made-up options of the same five subjects, only to illustrate the app. */
const OPTIONS: ViewSection[][] = [
  [at('a', MON_THU, 7, 8), at('b', MON_WED, 8, 10), at('c', TUE_THU, 8, 10), at('d', FRI, 7, 10), at('e', MON_WED, 10, 12)],
  [at('a', MON_THU, 9, 10), at('b', TUE_THU, 7, 9), at('c', MON_WED, 7, 9), at('d', FRI, 8, 11), at('e', TUE_THU, 11, 13)],
  [at('a', MON_THU, 7, 8), at('b', TUE_THU, 10, 12), at('c', MON_WED, 8, 10), at('d', FRI, 7, 10), at('e', TUE_THU, 8, 10)],
  [at('a', MON_THU, 11, 12), at('b', MON_WED, 7, 9), at('c', TUE_THU, 7, 9), at('d', FRI, 9, 12), at('e', MON_WED, 9, 11)],
];
const COLORS = { a: 1, b: 2, c: 3, d: 4, e: 5 };
/** The total the label pretends there are, like «Opción 1 de 12» in Horarios. */
const TOTAL = 12;
/** The options share one range so the card keeps its size as they change. */
const RANGE = toPreviewRange(OPTIONS);

export const TEASER_INTERVAL_MS = 3200;

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Decorative thumbnail that cycles through a few schedule options, like the
 * strip in Horarios. It stays on the first one when motion is reduced.
 */
export function OptionsTeaser() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      return;
    }

    const timer = window.setInterval(
      () => setIndex((value) => (value + 1) % OPTIONS.length),
      TEASER_INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, []);

  const sections = OPTIONS[index];
  const facts = toFacts(sections);

  return (
    <div className="cg-teaser" aria-hidden="true">
      <div key={index} className="cg-teaser__option">
        <SchedulePreview sections={sections} colors={COLORS} range={RANGE} />
        <p className="cg-teaser__label">
          <strong>
            Opción {index + 1} de {TOTAL}
          </strong>
          <span>
            Sales a las {facts.exitMin === null ? '' : formatHour(facts.exitMin)},{' '}
            {formatFreeTime(facts.freeMinutesWeekly)}
          </span>
        </p>
      </div>
    </div>
  );
}
