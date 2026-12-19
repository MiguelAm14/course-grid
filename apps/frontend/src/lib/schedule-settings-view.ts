import type {
  BlockingFilter,
  DiaSemana,
  GenerateSchedulesRequest,
  HourRange,
  ScheduleSort,
} from '@course-grid/shared';
import { formatHour } from './hour-range';
import { formatDuration } from './schedule-view';

/**
 * The «Ajustes» panel of Horarios: what the student picked and how each row
 * reads. Only presentation and the request body live here; the API filters,
 * sorts and counts (FR-024). Nothing here is stored in the account (FR-025).
 */

/** A group the student pinned from the option they were viewing. */
export interface PinnedGroup {
  offeringId: string;
  subjectId: string;
  materia: string;
  seccion: string;
}

/** A blocked time as the student edits it; `id` keeps React keys stable. */
export interface BlockedTimeDraft {
  id: number;
  desde: string;
  hasta: string;
  dias: DiaSemana[];
}

export interface ScheduleSettings {
  sort: ScheduleSort | null;
  /** Weekly free minutes allowed; 0 is «sin huecos» and null has no limit. */
  maxFreeMinutes: number | null;
  blockedTimes: BlockedTimeDraft[];
  droppedSubjectIds: string[];
  pinned: PinnedGroup[];
  overlapSubjectIds: string[];
}

export const NO_SETTINGS: ScheduleSettings = {
  sort: null,
  maxFreeMinutes: null,
  blockedTimes: [],
  droppedSubjectIds: [],
  pinned: [],
  overlapSubjectIds: [],
};

export const WEEKDAYS: DiaSemana[] = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

export const WEEKDAY_ABBR: Record<DiaSemana, string> = {
  Lunes: 'L',
  Martes: 'M',
  Miércoles: 'Mi',
  Jueves: 'J',
  Viernes: 'V',
};

export const MAX_BLOCKED_TIMES = 10;

/** The «Hasta» stepper moves by whole hours, from 1 h to the API's 40 h. */
export const FREE_STEP_MINUTES = 60;
export const FREE_MAX_MINUTES = 2400;
export const FREE_DEFAULT_MINUTES = 360;

export const SORT_OPTIONS: Array<{ value: ScheduleSort | null; label: string }> = [
  { value: null, label: 'Como se generaron' },
  { value: 'EARLIEST_EXIT', label: 'Sales más temprano' },
  { value: 'LATEST_ENTRY', label: 'Entras más tarde' },
  { value: 'LEAST_FREE', label: 'Menos horas libres' },
];

/** A row's value: `changed` gets the highlighter, the rest reads in grey. */
export interface RowValue {
  text: string;
  changed: boolean;
}

export function sortValue(sort: ScheduleSort | null): RowValue {
  const option = SORT_OPTIONS.find((item) => item.value === sort) ?? SORT_OPTIONS[0];
  return { text: option.label, changed: sort !== null };
}

export function hoursValue(range: HourRange): RowValue {
  if (range.desde !== null && range.hasta !== null) {
    return { text: `${formatHour(range.desde)} a ${formatHour(range.hasta)}`, changed: true };
  }

  if (range.hasta !== null) {
    return { text: `Antes de ${formatHour(range.hasta)}`, changed: true };
  }

  if (range.desde !== null) {
    return { text: `Después de ${formatHour(range.desde)}`, changed: true };
  }

  return { text: 'Todo el día', changed: false };
}

export function freeValue(maxFreeMinutes: number | null): RowValue {
  if (maxFreeMinutes === null) {
    return { text: 'Las que sean', changed: false };
  }

  if (maxFreeMinutes === 0) {
    return { text: 'Sin huecos', changed: true };
  }

  return { text: `Hasta ${formatDuration(maxFreeMinutes)}`, changed: true };
}

export function isValidBlockedTime(blocked: BlockedTimeDraft): boolean {
  return blocked.desde < blocked.hasta && blocked.dias.length > 0;
}

export function blockedValue(blockedTimes: BlockedTimeDraft[]): RowValue {
  const valid = blockedTimes.filter(isValidBlockedTime);

  if (valid.length === 0) {
    return { text: 'Ninguna', changed: false };
  }

  if (valid.length === 1) {
    return {
      text: `${formatHour(valid[0].desde)} a ${formatHour(valid[0].hasta)}`,
      changed: true,
    };
  }

  return { text: String(valid.length), changed: true };
}

export function subjectsValue(droppedCount: number, pinnedCount: number): RowValue {
  const parts: string[] = [];

  if (droppedCount > 0) {
    parts.push(`${droppedCount} ${droppedCount === 1 ? 'quitada' : 'quitadas'}`);
  }

  if (pinnedCount > 0) {
    parts.push(`${pinnedCount} ${pinnedCount === 1 ? 'fija' : 'fijas'}`);
  }

  return parts.length === 0
    ? { text: 'Todas', changed: false }
    : { text: parts.join(', '), changed: true };
}

/** Exclusions come from Materias and stay in the account, so they read in grey. */
export function professorsValue(count: number): RowValue {
  return { text: count === 0 ? 'Ninguno' : String(count), changed: false };
}

export function overlapValue(count: number): RowValue {
  if (count === 0) {
    return { text: 'No', changed: false };
  }

  return { text: `${count} ${count === 1 ? 'materia' : 'materias'}`, changed: true };
}

/** Rows whose value is highlighted: the «K» of «con K ajustes». */
export function changedCount(settings: ScheduleSettings, hours: HourRange): number {
  return [
    sortValue(settings.sort),
    hoursValue(hours),
    freeValue(settings.maxFreeMinutes),
    blockedValue(settings.blockedTimes),
    subjectsValue(settings.droppedSubjectIds.length, settings.pinned.length),
    overlapValue(settings.overlapSubjectIds.length),
  ].filter((value) => value.changed).length;
}

/** Whether «Quitar mis ajustes» has anything to clear (the hours stay). */
export function hasTemporarySettings(settings: ScheduleSettings): boolean {
  return (
    settings.sort !== null ||
    settings.maxFreeMinutes !== null ||
    settings.blockedTimes.length > 0 ||
    settings.droppedSubjectIds.length > 0 ||
    settings.pinned.length > 0 ||
    settings.overlapSubjectIds.length > 0
  );
}

export interface SettingsRequest {
  body: GenerateSchedulesRequest;
  /** Draft id of each blocked time sent, by its position in the body. */
  blockedIds: number[];
}

/**
 * The generation body. A blocked time the student is still fixing is left out
 * until it is valid, so the API never rejects the whole request for it.
 */
export function toRequest(settings: ScheduleSettings): SettingsRequest {
  const valid = settings.blockedTimes.filter(isValidBlockedTime);

  return {
    body: {
      sort: settings.sort,
      maxFreeMinutes: settings.maxFreeMinutes,
      blockedTimes: valid.map(({ desde, hasta, dias }) => ({ desde, hasta, dias })),
      droppedSubjectIds: settings.droppedSubjectIds,
      pinnedOfferingIds: settings.pinned.map((pin) => pin.offeringId),
      overlapSubjectIds: settings.overlapSubjectIds,
    },
    blockedIds: valid.map((blocked) => blocked.id),
  };
}

/** «lunes a viernes», «lunes y miércoles», «martes, jueves y viernes». */
export function daysPhrase(dias: DiaSemana[]): string {
  const sorted = WEEKDAYS.filter((day) => dias.includes(day)).map((day) => day.toLowerCase());

  if (sorted.length === WEEKDAYS.length) {
    return 'lunes a viernes';
  }

  if (sorted.length <= 1) {
    return sorted.join('');
  }

  return `${sorted.slice(0, -1).join(', ')} y ${sorted[sorted.length - 1]}`;
}

export function optionsCount(total: number): string {
  return `${total} ${total === 1 ? 'opción' : 'opciones'}`;
}

/** « opciones, con 5 ajustes»: what follows «12 de 48» in the summary row. */
export function summaryTail(totalWithoutFilters: number, changed: number): string {
  const noun = totalWithoutFilters === 1 ? ' opción' : ' opciones';

  return changed === 0 ? noun : `${noun}, con ${changed} ${changed === 1 ? 'ajuste' : 'ajustes'}`;
}

/** «12 de 48 opciones, con 5 ajustes»: the summary row when the panel is closed. */
export function summaryLine(total: number, totalWithoutFilters: number, changed: number): string {
  return `${total} de ${totalWithoutFilters}${summaryTail(totalWithoutFilters, changed)}`;
}

export interface CauseContext {
  hours: HourRange;
  settings: ScheduleSettings;
  blockedIds: number[];
}

/** A filter that leaves zero options, named the way the panel names it (FR-029). */
export function causeLabel(filter: BlockingFilter, context: CauseContext): string {
  switch (filter.kind) {
    case 'HOURS_FROM':
      return `Entro después de ${formatHour(context.hours.desde ?? '')}`;
    case 'HOURS_TO':
      return `Salgo antes de ${formatHour(context.hours.hasta ?? '')}`;
    case 'MAX_FREE':
      return context.settings.maxFreeMinutes === 0
        ? 'Ninguna hora libre, sin huecos'
        : `Hasta ${formatDuration(context.settings.maxFreeMinutes ?? 0)} libres a la semana`;
    case 'BLOCKED_TIME': {
      const id = context.blockedIds[filter.index ?? -1];
      const blocked = context.settings.blockedTimes.find((item) => item.id === id);

      return blocked
        ? `Horas apartadas de ${formatHour(blocked.desde)} a ${formatHour(blocked.hasta)}, ${daysPhrase(blocked.dias)}`
        : 'Horas apartadas';
    }
    case 'PINNED': {
      const pin = context.settings.pinned.find((item) => item.offeringId === filter.offeringId);

      return pin ? `Grupo ${pin.seccion} fijo de ${pin.materia}` : 'Grupo fijo';
    }
  }
}

/** «Sin este ajuste hay 9 opciones». */
export function causeHint(filter: BlockingFilter): string {
  return `Sin este ajuste hay ${optionsCount(filter.totalWithout)}`;
}

export type SettingsRow = 'sort' | 'hours' | 'free' | 'blocked' | 'subjects' | 'professors' | 'overlap';

/** The red note under a row that is one of the causes: «Deja 0 opciones». */
export function rowZeroNotes(filters: BlockingFilter[]): Partial<Record<SettingsRow, string>> {
  const notes: Partial<Record<SettingsRow, string>> = {};
  const blocked = filters.filter((filter) => filter.kind === 'BLOCKED_TIME').length;
  const pinned = filters.filter((filter) => filter.kind === 'PINNED').length;

  if (filters.some((filter) => filter.kind === 'HOURS_FROM' || filter.kind === 'HOURS_TO')) {
    notes.hours = 'Deja 0 opciones';
  }

  if (filters.some((filter) => filter.kind === 'MAX_FREE')) {
    notes.free = 'Deja 0 opciones';
  }

  if (blocked > 0) {
    notes.blocked = blocked === 1 ? 'Una deja 0 opciones' : `${blocked} dejan 0 opciones`;
  }

  if (pinned > 0) {
    notes.subjects = pinned === 1 ? 'Un grupo fijo deja 0 opciones' : `${pinned} grupos fijos dejan 0 opciones`;
  }

  return notes;
}

/** The hour range without the side a cause names, to save it again. */
export function rangeWithout(range: HourRange, kind: 'HOURS_FROM' | 'HOURS_TO'): HourRange {
  return kind === 'HOURS_FROM' ? { ...range, desde: null } : { ...range, hasta: null };
}
