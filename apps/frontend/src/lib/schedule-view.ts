/**
 * Presentation helpers for schedules (research R6). They only reshape data the
 * server already returns: they never filter, reorder or discard combinations
 * (FR-041).
 */
import type { BlockedTime, CourseSession, ScheduleOverlap } from '@course-grid/shared';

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
  /**
   * Half of the day when two classes share time through an allowed overlap:
   * `left` is the class that loses time, `right` the one taken complete.
   */
  lane: 'left' | 'right' | null;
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

/** `subjectId|day` of every class that takes part in an overlap. */
function overlapDays(overlaps: ScheduleOverlap[]): Set<string> {
  const days = new Set<string>();

  for (const overlap of overlaps) {
    const day = dayIndex(overlap.dia);
    days.add(`${overlap.subjectId}|${day}`);
    days.add(`${overlap.otherSubjectId}|${day}`);
  }

  return days;
}

function laneOf(
  subjectId: string,
  day: number,
  startMin: number,
  endMin: number,
  overlaps: ScheduleOverlap[],
): 'left' | 'right' | null {
  const overlap = overlaps.find(
    (item) =>
      dayIndex(item.dia) === day &&
      (item.subjectId === subjectId || item.otherSubjectId === subjectId) &&
      toMinutes(item.horaInicio) < endMin &&
      startMin < toMinutes(item.horaFin),
  );

  if (!overlap) {
    return null;
  }

  return overlap.subjectId === subjectId ? 'left' : 'right';
}

/**
 * One bar per subject per run of consecutive days. A day where the subject
 * takes part in an overlap gets its own bar, drawn in half of the day (FR-032).
 */
export function toBars(sections: ViewSection[], overlaps: ScheduleOverlap[] = []): CalendarBar[] {
  const bars: CalendarBar[] = [];
  const shared = overlapDays(overlaps);

  for (const section of sections) {
    const alone = (day: number) => shared.has(`${section.subjectId}|${day}`);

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

        if (next === day + 1 && !alone(day) && !alone(next)) {
          continue;
        }

        const startMin = toMinutes(horaInicio);
        const endMin = toMinutes(horaFin);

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
          startMin,
          endMin,
          lane:
            runStart === day ? laneOf(section.subjectId, day, startMin, endMin, overlaps) : null,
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

/** The stretch a class loses to an overlap, drawn hatched on its half of the day. */
export interface LostBand {
  key: string;
  subjectId: string;
  day: number;
  start: number;
  end: number;
}

export function toLostBands(overlaps: ScheduleOverlap[]): LostBand[] {
  return overlaps.map((overlap) => ({
    key: `${overlap.subjectId}-${overlap.dia}-${overlap.horaInicio}`,
    subjectId: overlap.subjectId,
    day: dayIndex(overlap.dia),
    start: toMinutes(overlap.horaInicio),
    end: toMinutes(overlap.horaFin),
  }));
}

/** The overlap detail in three parts, so the subject that loses time can be bold. */
export interface OverlapDetail {
  key: string;
  /** «Viernes de 13:00 a 14:00» */
  when: string;
  /** The subject that loses time. */
  materia: string;
  /** «pierde 1 h por Sistemas Operativos» */
  loss: string;
}

/** «Viernes de 13:00 a 14:00: Gestión de Proyectos de Software pierde 1 h por Sistemas Operativos». */
export function overlapDetails(
  overlaps: ScheduleOverlap[],
  sections: Array<Pick<ViewSection, 'subjectId' | 'materia'>>,
): OverlapDetail[] {
  const materiaOf = (subjectId: string) =>
    sections.find((section) => section.subjectId === subjectId)?.materia ?? 'otra materia';

  return overlaps.map((overlap) => ({
    key: `${overlap.subjectId}-${overlap.dia}-${overlap.horaInicio}`,
    when: `${overlap.dia} de ${formatHour(toMinutes(overlap.horaInicio))} a ${formatHour(toMinutes(overlap.horaFin))}`,
    materia: overlap.materia,
    loss: `pierde ${formatDuration(overlap.minutos)} por ${materiaOf(overlap.otherSubjectId)}`,
  }));
}

export function overlapSentence(detail: OverlapDetail): string {
  return `${detail.when}: ${detail.materia} ${detail.loss}.`;
}

/** The note under a subject that loses time: «Pierde 1 h el viernes, de 13:00 a 14:00». */
export function subjectOverlapNote(subjectId: string, overlaps: ScheduleOverlap[]): string | null {
  const own = overlaps.filter((overlap) => overlap.subjectId === subjectId);

  if (own.length === 0) {
    return null;
  }

  return own
    .map(
      (overlap) =>
        `Pierde ${formatDuration(overlap.minutos)} el ${overlap.dia.toLowerCase()}, de ${formatHour(toMinutes(overlap.horaInicio))} a ${formatHour(toMinutes(overlap.horaFin))}`,
    )
    .join('; ');
}

/** A time the student set aside, drawn across a run of consecutive days. */
export interface BlockedBand {
  key: string;
  startDay: number;
  endDay: number;
  start: number;
  end: number;
  /** «Apartado, 9:00 a 10:00», with the times the student chose. */
  label: string;
}

function appliesOn(blocked: BlockedTime, day: number): boolean {
  return blocked.dias.length === 0 || (blocked.dias as readonly string[]).includes(DAY_NAMES[day]);
}

/**
 * The blocked times sent with the request, on the days shown and clipped to the
 * hours the calendar covers. Pure presentation of the student's own settings.
 */
export function toBlockedBands(
  blockedTimes: BlockedTime[],
  days: number[],
  axis: { start: number; end: number },
): BlockedBand[] {
  const bands: BlockedBand[] = [];

  blockedTimes.forEach((blocked, index) => {
    const start = Math.max(toMinutes(blocked.desde), axis.start);
    const end = Math.min(toMinutes(blocked.hasta), axis.end);

    if (end <= start) {
      return;
    }

    const label = `Apartado, ${formatHour(toMinutes(blocked.desde))} a ${formatHour(toMinutes(blocked.hasta))}`;
    let run: BlockedBand | null = null;

    for (const day of [...days].sort((a, b) => a - b)) {
      if (!appliesOn(blocked, day)) {
        run = null;
        continue;
      }

      if (run && run.endDay === day - 1) {
        run.endDay = day;
        continue;
      }

      run = { key: `${index}-${day}`, startDay: day, endDay: day, start, end, label };
      bands.push(run);
    }
  });

  return bands;
}

/** Free gaps without the blocked time, so «Hora libre» and «Apartado» never cover each other. */
export function withoutBlocked(
  gapsByDay: Record<number, Array<[number, number]>>,
  blockedTimes: BlockedTime[],
): Record<number, Array<[number, number]>> {
  if (blockedTimes.length === 0) {
    return gapsByDay;
  }

  const result: Record<number, Array<[number, number]>> = {};

  for (const [key, gaps] of Object.entries(gapsByDay)) {
    const day = Number(key);
    let pieces = gaps;

    for (const blocked of blockedTimes.filter((item) => appliesOn(item, day))) {
      const from = toMinutes(blocked.desde);
      const to = toMinutes(blocked.hasta);
      pieces = pieces.flatMap(([start, end]): Array<[number, number]> =>
        to <= start || from >= end
          ? [[start, end]]
          : ([
              [start, Math.min(from, end)],
              [Math.max(to, start), end],
            ] as Array<[number, number]>).filter(([a, b]) => b > a),
      );
    }

    result[day] = pieces;
  }

  return result;
}
