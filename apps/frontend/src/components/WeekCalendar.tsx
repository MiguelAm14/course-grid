import { useState } from 'react';
import type { CSSProperties } from 'react';
import {
  DAY_NAMES,
  DAY_SHORT,
  barLabel,
  formatDayRange,
  formatHour,
  hoursAxis,
  toBars,
  toFacts,
  toFreeBands,
} from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import './WeekCalendar.css';

/** Granularity of the grid rows, in minutes. */
const SLOT = 5;
const DEFAULT_AXIS = { start: 7 * 60, end: 14 * 60 };

export interface WeekCalendarProps {
  sections: ViewSection[];
  /** Colour index per subject id (see `useSubjectColors`). */
  colors: Record<string, number>;
  variant?: 'full' | 'mini';
  highlightedSubjectId?: string | null;
  onSubjectFocus?: (subjectId: string | null) => void;
  /** Shows one day at a time with a day picker (narrow screens, FR-036). */
  singleDay?: boolean;
  /** Accessible name of the calendar. */
  label?: string;
}

/** Weekly calendar with one bar per subject per run of consecutive days. */
export function WeekCalendar({
  sections,
  colors,
  variant = 'full',
  highlightedSubjectId = null,
  onSubjectFocus,
  singleDay = false,
  label = 'Calendario semanal',
}: WeekCalendarProps) {
  const facts = toFacts(sections);
  const bars = toBars(sections);
  const axis =
    facts.entryMin !== null && facts.exitMin !== null
      ? hoursAxis(facts.entryMin, facts.exitMin)
      : DEFAULT_AXIS;
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const mini = variant === 'mini';
  const isSingle = singleDay && !mini;
  const firstClassDay =
    facts.days.find((day) => bars.some((bar) => bar.startDay <= day && day <= bar.endDay)) ??
    facts.days[0];
  const currentDay = pickedDay ?? firstClassDay;
  const visibleDays = isSingle ? [currentDay] : facts.days;
  const column = (day: number) => visibleDays.indexOf(day) + 2;
  const row = (minutes: number) => (minutes - axis.start) / SLOT + 1;
  const hours: number[] = [];

  for (let hour = axis.start; hour <= axis.end; hour += 60) {
    hours.push(hour);
  }

  const style = {
    '--cg-cal-days': visibleDays.length,
    '--cg-cal-slots': (axis.end - axis.start) / SLOT,
  } as CSSProperties;

  const visibleBars = bars
    .filter((bar) => visibleDays.some((day) => bar.startDay <= day && day <= bar.endDay))
    .map((bar) => {
      const start = Math.max(bar.startDay, visibleDays[0]);
      const end = Math.min(bar.endDay, visibleDays[visibleDays.length - 1]);
      return { bar, start, end };
    });

  // Free time at the same hour on consecutive days is one band, like the bars.
  const gaps = mini ? [] : toFreeBands(facts.freeGapsByDay, visibleDays);

  return (
    <figure
      className={`cg-calendar cg-calendar--${variant}`}
      style={style}
      role={mini ? 'img' : 'group'}
      aria-label={label}
    >
      {isSingle && (
        <div className="cg-calendar__picker" role="group" aria-label="Día">
          {facts.days.map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={day === currentDay}
              onClick={() => setPickedDay(day)}
            >
              {DAY_NAMES[day]}
            </button>
          ))}
        </div>
      )}

      <div className="cg-calendar__grid" aria-hidden={mini || undefined}>
        <div className="cg-calendar__header">
          {visibleDays.map((day) => (
            <div
              key={day}
              className="cg-calendar__day"
              style={{ gridColumn: column(day) }}
            >
              {mini ? DAY_SHORT[day] : DAY_NAMES[day]}
            </div>
          ))}
        </div>

        <div className="cg-calendar__body">
          {!mini && (
            <div className="cg-calendar__axis">
              {hours.map((hour) => (
                <span
                  key={hour}
                  className="cg-calendar__hour"
                  style={{
                    top: `${((hour - axis.start) / (axis.end - axis.start)) * 100}%`,
                  }}
                >
                  {formatHour(hour)}
                </span>
              ))}
            </div>
          )}

          {gaps.map((gap) => (
            <div
              key={gap.key}
              className="cg-calendar__gap"
              style={{
                gridColumn: `${column(gap.startDay)} / ${column(gap.endDay) + 1}`,
                gridRow: `${row(gap.start)} / ${row(gap.end)}`,
              }}
            >
              <span>Hora libre</span>
            </div>
          ))}

          {visibleBars.map(({ bar, start, end }) => {
            const placement = {
              gridColumn: `${column(start)} / ${column(end) + 1}`,
              gridRow: `${row(bar.startMin)} / ${row(bar.endMin)}`,
            };
            const color = `cg-hl-${colors[bar.subjectId] ?? 0}`;

            if (mini) {
              return (
                <div
                  key={bar.key}
                  className={`cg-calendar__bar cg-block ${color}`}
                  style={placement}
                />
              );
            }

            const state =
              highlightedSubjectId === null
                ? ''
                : highlightedSubjectId === bar.subjectId
                  ? ' is-highlighted'
                  : ' is-dimmed';

            return (
              <button
                key={bar.key}
                type="button"
                className={`cg-calendar__bar cg-block ${color}${state}`}
                style={placement}
                aria-label={barLabel(bar)}
                title={`${bar.materia} · ${bar.salon}`}
                onMouseEnter={() => onSubjectFocus?.(bar.subjectId)}
                onMouseLeave={() => onSubjectFocus?.(null)}
                onFocus={() => onSubjectFocus?.(bar.subjectId)}
                onBlur={() => onSubjectFocus?.(null)}
                onClick={() => onSubjectFocus?.(bar.subjectId)}
              >
                <span className="cg-calendar__name">{bar.materia}</span>
                <span className="cg-calendar__room">
                  {bar.salon}, {formatDayRange(bar.startDay, bar.endDay).toLowerCase()}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </figure>
  );
}
