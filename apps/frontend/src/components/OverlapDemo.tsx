import type { CSSProperties } from 'react';
import './OverlapDemo.css';

interface DemoBar {
  name: string;
  /** Shown instead of `name` when the columns get narrow. */
  short?: string;
  /** First day column, 0 = Lunes. */
  col: number;
  span?: number;
  /** Start and end hour. */
  start: number;
  end: number;
  hl: number;
  /** Seconds before it drops onto the sheet. */
  delay: number;
}

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie'];
const FIRST_HOUR = 7;
const HOURS = 6;

const BARS: DemoBar[] = [
  { name: 'Cálculo', col: 0, span: 4, start: 7, end: 8, hl: 1, delay: 0.1 },
  { name: 'Química', short: 'Quím.', col: 4, start: 7, end: 10, hl: 3, delay: 0.25 },
  { name: 'Taller', col: 0, start: 8, end: 10, hl: 4, delay: 0.4 },
  { name: 'Taller', col: 2, start: 8, end: 10, hl: 4, delay: 0.5 },
  { name: 'Programación', short: 'Prog.', col: 1, start: 8, end: 10, hl: 2, delay: 0.6 },
  { name: 'Programación', short: 'Prog.', col: 3, start: 8, end: 10, hl: 2, delay: 0.7 },
];

/** Where the late arrival first lands (on top of Programación) and where it ends up. */
const LATE = { name: 'Física', col: 1, from: 9, to: 10, hl: 5 };

function style(values: Record<string, number>): CSSProperties {
  return values as unknown as CSSProperties;
}

/**
 * Decorative week that plays one story once: a class lands on top of another
 * («Empalme»), then moves to a free hour. Without motion it shows the end.
 */
export function OverlapDemo() {
  return (
    <div className="cg-overlap" aria-hidden="true">
      <div className="cg-overlap__days">
        {DAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div className="cg-overlap__body">
        <div className="cg-overlap__axis">
          {Array.from({ length: HOURS }, (_, index) => (
            <span key={index} style={style({ '--row': index })}>
              {FIRST_HOUR + index}:00
            </span>
          ))}
        </div>

        <div className="cg-overlap__plane">
          {BARS.map((bar, index) => (
            <div
              key={index}
              className={`cg-overlap__bar cg-block cg-hl-${bar.hl}`}
              style={style({
                '--col': bar.col,
                '--span': bar.span ?? 1,
                '--start': bar.start - FIRST_HOUR,
                '--len': bar.end - bar.start,
                '--delay': bar.delay,
              })}
            >
              <strong>
                <span className={bar.short ? 'cg-overlap__long' : undefined}>{bar.name}</span>
                {bar.short && <span className="cg-overlap__short">{bar.short}</span>}
              </strong>
              {bar.end - bar.start > 1 && (
                <small>
                  {String(bar.start).padStart(2, '0')}:00 a {String(bar.end).padStart(2, '0')}:00
                </small>
              )}
            </div>
          ))}

          <div
            className={`cg-overlap__bar cg-overlap__late cg-block cg-hl-${LATE.hl}`}
            style={style({
              '--col': LATE.col,
              '--span': 1,
              '--start': LATE.to - FIRST_HOUR,
              '--len': 2,
            })}
          >
            <strong>{LATE.name}</strong>
            <small>10:00 a 12:00</small>
          </div>

          <div
            className="cg-overlap__clash"
            style={style({
              '--col': LATE.col,
              '--start': LATE.from - FIRST_HOUR,
              '--len': 1,
            })}
          >
            <span>Empalme</span>
          </div>
        </div>
      </div>

      <p className="cg-overlap__verdict">
        <svg viewBox="0 0 16 16" width="18" height="18">
          <path
            d="M3 8.5l3 3 7-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Sin empalmes
      </p>
    </div>
  );
}
