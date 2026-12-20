import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, TouchEvent } from 'react';
import type { BlockedTime, ScheduleOverlap } from '@course-grid/shared';
import {
  DAY_NAMES,
  DAY_SHORT,
  barLabel,
  formatDayRange,
  formatDuration,
  formatHour,
  hoursAxis,
  toBars,
  toFacts,
  toBlockedBands,
  toFreeBands,
  toLostBands,
  withoutBlocked,
  toMinutes,
} from '../lib/schedule-view';
import type { CalendarBar, ViewSection } from '../lib/schedule-view';
import './WeekCalendar.css';

/** Granularity of the grid rows, in minutes. */
const SLOT = 5;
const DEFAULT_AXIS = { start: 7 * 60, end: 14 * 60 };
/** Shortest horizontal travel, in px, that counts as a swipe between days. */
const SWIPE_MIN = 50;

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
  /** Allowed overlaps: both classes side by side, the lost time hatched (FR-032). */
  overlaps?: ScheduleOverlap[];
  /** Times the student set aside in the panel, drawn as «Apartado» bands. */
  blockedTimes?: BlockedTime[];
}

const NO_OVERLAPS: ScheduleOverlap[] = [];
const NO_BLOCKED: BlockedTime[] = [];

/** «, pierde 1 h por empalme de 13:00 a 14:00» for the bar of a class that loses time. */
function lossNote(bar: CalendarBar, overlaps: ScheduleOverlap[]): string {
  if (bar.lane !== 'left') {
    return '';
  }

  return overlaps
    .filter((overlap) => overlap.subjectId === bar.subjectId && DAY_NAMES[bar.startDay] === overlap.dia)
    .map(
      (overlap) =>
        `, pierde ${formatDuration(overlap.minutos)} por empalme de ${formatHour(toMinutes(overlap.horaInicio))} a ${formatHour(toMinutes(overlap.horaFin))}`,
    )
    .join('');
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
  overlaps = NO_OVERLAPS,
  blockedTimes = NO_BLOCKED,
}: WeekCalendarProps) {
  const facts = toFacts(sections);
  const bars = toBars(sections, overlaps);
  const axis =
    facts.entryMin !== null && facts.exitMin !== null
      ? hoursAxis(facts.entryMin, facts.exitMin)
      : DEFAULT_AXIS;
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  // Which way the last day change went, to slide the new day in from that side.
  const [slide, setSlide] = useState<{ day: number; from: 'next' | 'prev' } | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const mini = variant === 'mini';
  const isSingle = singleDay && !mini;
  const firstClassDay =
    facts.days.find((day) => bars.some((bar) => bar.startDay <= day && day <= bar.endDay)) ??
    facts.days[0];
  const currentDay = pickedDay ?? firstClassDay;
  const visibleDays = isSingle ? [currentDay] : facts.days;

  function showDay(day: number) {
    const from = facts.days.indexOf(currentDay);
    const to = facts.days.indexOf(day);

    if (day !== currentDay && from !== -1 && to !== -1) {
      setSlide({ day, from: to > from ? 'next' : 'prev' });
    }
    setPickedDay(day);
  }

  // A swipe to the left shows the next day and one to the right the previous
  // day (FR-036, 2026-12-20). Mostly vertical gestures stay page scrolls.
  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    touchStart.current =
      event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;

    if (!start || !touch) {
      return;
    }

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) {
      return;
    }

    const index = facts.days.indexOf(currentDay);
    const target = index === -1 ? undefined : facts.days[index + (dx < 0 ? 1 : -1)];

    if (target !== undefined) {
      showDay(target);
    }
  }

  // Keep the shown day's button in view in the picker, which scrolls sideways
  // on narrow screens. Only the picker scrolls, never the page.
  useEffect(() => {
    const picker = pickerRef.current;
    const button = picker?.querySelector<HTMLElement>('[aria-pressed="true"]');

    if (!picker || !button) {
      return;
    }

    const box = picker.getBoundingClientRect();
    const target = button.getBoundingClientRect();

    if (target.left < box.left) {
      picker.scrollLeft -= box.left - target.left;
    } else if (target.right > box.right) {
      picker.scrollLeft += target.right - box.right;
    }
  }, [currentDay]);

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
  const gaps = mini ? [] : toFreeBands(withoutBlocked(facts.freeGapsByDay, blockedTimes), visibleDays);
  const blocked = mini ? [] : toBlockedBands(blockedTimes, visibleDays, axis);
  const lost = toLostBands(overlaps).filter((band) => visibleDays.includes(band.day));

  return (
    <figure
      className={`cg-calendar cg-calendar--${variant}`}
      style={style}
      role={mini ? 'img' : 'group'}
      aria-label={label}
    >
      {isSingle && (
        <div ref={pickerRef} className="cg-calendar__picker" role="group" aria-label="Día">
          {facts.days.map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={day === currentDay}
              onClick={() => showDay(day)}
            >
              {DAY_NAMES[day]}
            </button>
          ))}
        </div>
      )}

      <div
        // A new key per day restarts the slide-in animation.
        key={isSingle ? currentDay : 'week'}
        className={[
          'cg-calendar__grid',
          isSingle && 'cg-calendar__grid--single',
          isSingle && slide?.day === currentDay && `cg-calendar__grid--from-${slide.from}`,
        ]
          .filter(Boolean)
          .join(' ')}
        aria-hidden={mini || undefined}
        onTouchStart={isSingle ? handleTouchStart : undefined}
        onTouchEnd={isSingle ? handleTouchEnd : undefined}
        onTouchCancel={isSingle ? () => (touchStart.current = null) : undefined}
      >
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

          {blocked.map((band) => (
            <div
              key={band.key}
              className="cg-calendar__blocked"
              style={{
                gridColumn: `${column(band.startDay)} / ${column(band.endDay) + 1}`,
                gridRow: `${row(band.start)} / ${row(band.end)}`,
              }}
            >
              <span>{band.label}</span>
            </div>
          ))}

          {visibleBars.map(({ bar, start, end }) => {
            const placement = {
              gridColumn: `${column(start)} / ${column(end) + 1}`,
              gridRow: `${row(bar.startMin)} / ${row(bar.endMin)}`,
            };
            const color = `cg-hl-${colors[bar.subjectId] ?? 0}${bar.lane ? ` cg-calendar__bar--${bar.lane}` : ''}`;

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
                aria-label={`${barLabel(bar)}${lossNote(bar, overlaps)}`}
                title={`${bar.materia} · ${bar.salon}`}
                onMouseEnter={() => onSubjectFocus?.(bar.subjectId)}
                onMouseLeave={() => onSubjectFocus?.(null)}
                onFocus={() => onSubjectFocus?.(bar.subjectId)}
                onBlur={() => onSubjectFocus?.(null)}
                onClick={() => onSubjectFocus?.(bar.subjectId)}
              >
                {bar.lane ? (
                  // Half a column only fits the clave and the room, as in the mockup.
                  <>
                    <span className="cg-calendar__name">{bar.clave}</span>
                    <span className="cg-calendar__room">{bar.salon}</span>
                  </>
                ) : (
                  <>
                    <span className="cg-calendar__name">{bar.materia}</span>
                    <span className="cg-calendar__room">
                      {bar.salon}, {formatDayRange(bar.startDay, bar.endDay).toLowerCase()}
                    </span>
                  </>
                )}
              </button>
            );
          })}

          {lost.map((band) => (
            <div
              key={band.key}
              className="cg-calendar__lost"
              aria-hidden="true"
              style={{
                gridColumn: column(band.day),
                gridRow: `${row(band.start)} / ${row(band.end)}`,
              }}
            >
              {!mini && <span>Empalme</span>}
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
}
