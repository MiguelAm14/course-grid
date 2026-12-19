/**
 * Presentation helpers for schedules (research R6). They only reshape data the
 * server already returns: they never filter, reorder or discard combinations
 * (FR-041).
 */
import type { CourseSession } from '@course-grid/shared';

/** The fields of a section that the views need (combination or saved). */
export interface ViewSection {
  offeringId: string;
  subjectId: string;
  clave: string;
  materia: string;
  seccion: string;
  profesor: string;
  horarios: CourseSession[];
}

/** Day order used by the calendar: 0 = Monday … 5 = Saturday. */
export const DAY_NAMES = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

/** Short day labels for small calendars. */
export const DAY_SHORT = ['L', 'M', 'M', 'J', 'V', 'S'] as const;

const SATURDAY = 5;

/** A calendar bar: one subject over a run of consecutive days (FR-023). */
export interface CalendarBar {
  key: string;
  subjectId: string;
  offeringId: string;
  clave: string;
  materia: string;
  seccion: string;
  profesor: string;
  salon: string;
  startDay: number;
  endDay: number;
  startMin: number;
  endMin: number;
}

/** Key facts of a combination or saved schedule (FR-025, FR-031). */
export interface CombinationFacts {
  entryMin: number | null;
  exitMin: number | null;
  freeMinutesWeekly: number;
  freeGapsByDay: Record<number, Array<[number, number]>>;
  days: number[];
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** "1 h", "2 h 30 min", "45 min". */
/** "7:00", "14:30": a clock time without the leading zero, for headings and axes. */
export function formatHour(total: number): string {
  return formatMinutes(total).replace(/^0/, '');
}

export function formatDuration(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }

  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** «libre a la semana» or «libres a la semana»: the free time is the weekly sum. */
export function freeTimeWords(total: number): string {
  return `${total === 60 ? 'libre' : 'libres'} a la semana`;
}

/**
 * «1 h libre a la semana», «2 h 30 min libres a la semana», «sin huecos». The
 * total adds up every gap of the week, so it says so: it is not per day.
 */
export function formatFreeTime(total: number): string {
  return total === 0 ? 'sin huecos' : `${formatFreeAmount(total)} a la semana`;
}

/** «7 h libres», «1 h libre», «sin huecos»: the amount without «a la semana». */
export function formatFreeAmount(total: number): string {
  if (total === 0) {
    return 'sin huecos';
  }

  return `${formatDuration(total)} ${total === 60 ? 'libre' : 'libres'}`;
}

export function dayIndex(dia: string): number {
  return (DAY_NAMES as readonly string[]).indexOf(dia);
}

export function toBars(sections: ViewSection[]): CalendarBar[] {
  const bars: CalendarBar[] = [];

  for (const section of sections) {
    const groups = new Map<string, number[]>();

    for (const session of section.horarios) {
      const day = dayIndex(session.dia);

      if (day < 0) {
        continue;
      }

      const key = `${session.horaInicio}|${session.horaFin}|${session.salon}`;
      groups.set(key, [...(groups.get(key) ?? []), day]);
    }

    for (const [key, days] of groups) {
      const [horaInicio, horaFin, salon] = key.split('|');
      const sorted = [...new Set(days)].sort((a, b) => a - b);
      let runStart = sorted[0];

      for (let i = 0; i < sorted.length; i += 1) {
        const day = sorted[i];
        const next = sorted[i + 1];

        if (next === day + 1) {
          continue;
        }

        bars.push({
          key: `${section.offeringId}-${runStart}-${horaInicio}`,
          subjectId: section.subjectId,
          offeringId: section.offeringId,
          clave: section.clave,
          materia: section.materia,
          seccion: section.seccion,
          profesor: section.profesor,
          salon,
          startDay: runStart,
          endDay: day,
          startMin: toMinutes(horaInicio),
          endMin: toMinutes(horaFin),
        });
        runStart = next;
      }
    }
  }

  return bars.sort(
    (a, b) => a.startDay - b.startDay || a.startMin - b.startMin,
  );
}

export function toFacts(sections: ViewSection[]): CombinationFacts {
  const byDay = new Map<number, Array<[number, number]>>();
  let entryMin: number | null = null;
  let exitMin: number | null = null;

  for (const section of sections) {
    for (const session of section.horarios) {
      const day = dayIndex(session.dia);

      if (day < 0) {
        continue;
      }

      const start = toMinutes(session.horaInicio);
      const end = toMinutes(session.horaFin);
      byDay.set(day, [...(byDay.get(day) ?? []), [start, end]]);
      entryMin = entryMin === null ? start : Math.min(entryMin, start);
      exitMin = exitMin === null ? end : Math.max(exitMin, end);
    }
  }

  const freeGapsByDay: Record<number, Array<[number, number]>> = {};
  let freeMinutesWeekly = 0;

  for (const [day, intervals] of byDay) {
    const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
    const gaps: Array<[number, number]> = [];
    let cursor = sorted[0][1];

    for (const [start, end] of sorted.slice(1)) {
      if (start > cursor) {
        gaps.push([cursor, start]);
        freeMinutesWeekly += start - cursor;
      }
      cursor = Math.max(cursor, end);
    }

    freeGapsByDay[day] = gaps;
  }

  const days = [0, 1, 2, 3, 4];

  if (byDay.has(SATURDAY)) {
    days.push(SATURDAY);
  }

  return { entryMin, exitMin, freeMinutesWeekly, freeGapsByDay, days };
}

/** Whole-hour range for the calendar axis, always including the exit time. */
export function hoursAxis(
  entryMin: number,
  exitMin: number,
): { start: number; end: number } {
  return {
    start: Math.floor(entryMin / 60) * 60,
    end: Math.ceil(exitMin / 60) * 60,
  };
}

/** Automatic name of a saved combination (FR-029). */
export function autoName(
  facts: Pick<CombinationFacts, 'exitMin' | 'freeMinutesWeekly'>,
): string {
  if (facts.exitMin === null) {
    return 'Horario sin clases';
  }

  return `Sales a las ${formatMinutes(facts.exitMin)}, ${formatFreeTime(facts.freeMinutesWeekly)}`;
}

/**
 * Identity of a combination by its groups, regardless of order. Mirrors how the
 * server detects duplicate saved schedules (saved-schedules.service.ts).
 */
export function combinationSignature(offeringIds: string[]): string {
  return [...offeringIds].sort().join(',');
}

/** "Lunes a jueves", "Lunes", "Lunes y martes". */
export function formatDayRange(startDay: number, endDay: number): string {
  const first = DAY_NAMES[startDay];

  if (startDay === endDay) {
    return first;
  }

  const last = DAY_NAMES[endDay].toLowerCase();
  return endDay === startDay + 1 ? `${first} y ${last}` : `${first} a ${last}`;
}

/** When and where a bar meets: «Lunes a jueves, 07:00 a 08:00, salón A-12». */
export function barDetail(bar: CalendarBar): string {
  return `${formatDayRange(bar.startDay, bar.endDay)}, ${formatMinutes(bar.startMin)} a ${formatMinutes(bar.endMin)}, salón ${bar.salon}`;
}

/** Accessible description of a calendar bar. */
export function barLabel(bar: CalendarBar): string {
  return `${bar.materia}, grupo ${bar.seccion}, ${barDetail(bar)}`;
}

/** Free time drawn as one band over a run of consecutive days. */
export interface FreeBand {
  key: string;
  startDay: number;
  endDay: number;
  start: number;
  end: number;
}

/**
 * Joins the free gaps that fall at the same time on consecutive days, the same
 * way `toBars` joins a subject's days, so the calendar draws one band.
 */
export function toFreeBands(
  gapsByDay: Record<number, Array<[number, number]>>,
  days: number[],
): FreeBand[] {
  const bands: FreeBand[] = [];
  const open = new Map<string, FreeBand>();

  for (const day of [...days].sort((a, b) => a - b)) {
    for (const [start, end] of gapsByDay[day] ?? []) {
      const time = `${start}-${end}`;
      const band = open.get(time);

      if (band && band.endDay === day - 1) {
        band.endDay = day;
        continue;
      }

      const next = { key: `${day}-${time}`, startDay: day, endDay: day, start, end };
      bands.push(next);
      open.set(time, next);
    }
  }

  return bands;
}

/** Hours and days that a set of thumbnails share, so they all measure the same. */
export interface PreviewRange {
  firstHour: number;
  lastHour: number;
  days: number;
}

/** The smallest range that fits every combination: earliest entry to latest exit. */
export function toPreviewRange(sectionLists: ViewSection[][]): PreviewRange | null {
  let first = Infinity;
  let last = -Infinity;
  let lastDay = 4;

  for (const sections of sectionLists) {
    for (const section of sections) {
      for (const session of section.horarios) {
        const day = dayIndex(session.dia);

        if (day < 0) {
          continue;
        }

        first = Math.min(first, toMinutes(session.horaInicio));
        last = Math.max(last, toMinutes(session.horaFin));
        lastDay = Math.max(lastDay, day);
      }
    }
  }

  if (first === Infinity) {
    return null;
  }

  return {
    firstHour: Math.floor(first / 60),
    lastHour: Math.ceil(last / 60),
    days: lastDay + 1,
  };
}

/** Day abbreviations for lists: miércoles is «Mi» so it is not read as martes. */
export const DAY_ABBR = ['L', 'M', 'Mi', 'J', 'V', 'S'] as const;

/** «L–V», «L, Mi», «L–Mi, V»: runs of three or more days collapse to a range. */
export function formatDayList(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const parts: string[] = [];
  let runStart = 0;

  for (let i = 0; i < sorted.length; i += 1) {
    if (sorted[i + 1] === sorted[i] + 1) {
      continue;
    }

    const run = sorted.slice(runStart, i + 1).map((day) => DAY_ABBR[day]);
    parts.push(run.length >= 3 ? `${run[0]}–${run[run.length - 1]}` : run.join(', '));
    runStart = i + 1;
  }

  return parts.join(', ');
}

function daysBy(section: ViewSection, key: (session: CourseSession) => string): Map<string, number[]> {
  const groups = new Map<string, number[]>();

  for (const session of section.horarios) {
    const day = dayIndex(session.dia);

    if (day >= 0) {
      groups.set(key(session), [...(groups.get(key(session)) ?? []), day]);
    }
  }

  return groups;
}

/** When a group meets, one line per time: «L–V 10:00–11:00». */
export function sectionTimes(section: ViewSection): string[] {
  return [...daysBy(section, (session) => `${session.horaInicio}|${session.horaFin}`)]
    .sort((a, b) => Math.min(...a[1]) - Math.min(...b[1]))
    .map(([time, days]) => {
      const [start, end] = time.split('|');
      return `${formatDayList(days)} ${formatHour(toMinutes(start))}–${formatHour(toMinutes(end))}`;
    });
}

/** Where a group meets: «19L», or one line per room with its days when it changes. */
export function sectionRooms(section: ViewSection): string[] {
  const rooms = [...daysBy(section, (session) => session.salon.trim())].filter(
    ([salon]) => salon !== '',
  );

  if (rooms.length <= 1) {
    return rooms.map(([salon]) => salon);
  }

  return rooms
    .sort((a, b) => b[1].length - a[1].length || Math.min(...a[1]) - Math.min(...b[1]))
    .map(([salon, days]) => `${salon} (${formatDayList(days)})`);
}

const NAME_PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e']);

/** «DE AVILA SANCHEZ RICARDO» → «De Avila Sanchez Ricardo»; particles stay lower case. */
export function formatPersonName(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase('es')
    .split(/\s+/)
    .map((word, index) =>
      index > 0 && NAME_PARTICLES.has(word)
        ? word
        : word.charAt(0).toLocaleUpperCase('es') + word.slice(1),
    )
    .join(' ');
}
