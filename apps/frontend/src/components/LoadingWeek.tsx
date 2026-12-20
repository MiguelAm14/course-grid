import type { CSSProperties } from 'react';
import './LoadingWeek.css';

const DAYS = ['L', 'M', 'M', 'J', 'V'];

/**
 * A made-up week, only to illustrate the app while it loads: one row per hour,
 * one column per weekday, and the highlighter colour of each cell (null = free).
 */
const WEEK: (number | null)[][] = [
  [1, 1, 1, 1, 4],
  [2, 2, 2, 2, 4],
  [3, 5, 3, 5, null],
  [3, 5, 3, 5, null],
  [6, null, 6, null, 6],
  [null, null, null, null, null],
];

/** The subjects drop in in this order, one every STEP_S seconds. */
const ORDER = [1, 2, 3, 5, 4, 6];
const STEP_S = 0.45;

/**
 * The wait for the server (DE-01, FR-006): a week that fills itself in, one
 * subject after another, then clears and starts again. Decorative only.
 */
export function LoadingWeek() {
  return (
    <div className="cg-loading-week" aria-hidden="true">
      <div className="cg-loading-week__days">
        {DAYS.map((day, index) => (
          <span key={index}>{day}</span>
        ))}
      </div>
      <div className="cg-loading-week__grid">
        {WEEK.flatMap((row, hour) =>
          row.map((color, day) =>
            color === null ? (
              <span key={`${hour}-${day}`} className="cg-loading-week__cell" />
            ) : (
              <span
                key={`${hour}-${day}`}
                className={`cg-loading-week__cell is-filled cg-hl-${color}`}
                style={{ '--cg-delay': `${ORDER.indexOf(color) * STEP_S}s` } as CSSProperties}
              />
            ),
          ),
        )}
      </div>
    </div>
  );
}
