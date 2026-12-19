import { describe, expect, it } from 'vitest';
import type { BlockingFilter } from '@course-grid/shared';
import {
  blockedValue,
  causeHint,
  causeLabel,
  changedCount,
  daysPhrase,
  freeValue,
  hasTemporarySettings,
  hoursValue,
  NO_SETTINGS,
  overlapValue,
  professorsValue,
  rangeWithout,
  rowZeroNotes,
  sortValue,
  subjectsValue,
  summaryLine,
  toRequest,
} from './schedule-settings-view';
import type { BlockedTimeDraft, ScheduleSettings } from './schedule-settings-view';

const ANY = { desde: null, hasta: null };
const WEEK: BlockedTimeDraft['dias'] = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

function blocked(id: number, desde: string, hasta: string, dias = WEEK): BlockedTimeDraft {
  return { id, desde, hasta, dias };
}

function filter(partial: Partial<BlockingFilter>): BlockingFilter {
  return { kind: 'MAX_FREE', index: null, offeringId: null, totalWithout: 3, ...partial };
}

describe('row values', () => {
  it('reads the sort, and only a chosen one is highlighted', () => {
    expect(sortValue(null)).toEqual({ text: 'Como se generaron', changed: false });
    expect(sortValue('EARLIEST_EXIT')).toEqual({ text: 'Sales más temprano', changed: true });
    expect(sortValue('LEAST_FREE').text).toBe('Menos horas libres');
  });

  it('reads the class hours', () => {
    expect(hoursValue(ANY)).toEqual({ text: 'Todo el día', changed: false });
    expect(hoursValue({ desde: null, hasta: '15:00' }).text).toBe('Antes de 15:00');
    expect(hoursValue({ desde: '12:00', hasta: null }).text).toBe('Después de 12:00');
    expect(hoursValue({ desde: '07:00', hasta: '14:30' })).toEqual({
      text: '7:00 a 14:30',
      changed: true,
    });
  });

  it('reads the free time', () => {
    expect(freeValue(null)).toEqual({ text: 'Las que sean', changed: false });
    expect(freeValue(0)).toEqual({ text: 'Sin huecos', changed: true });
    expect(freeValue(360).text).toBe('Hasta 6 h');
  });

  it('counts only the blocked times that can be sent', () => {
    expect(blockedValue([])).toEqual({ text: 'Ninguna', changed: false });
    expect(blockedValue([blocked(1, '09:00', '10:00')]).text).toBe('9:00 a 10:00');
    expect(blockedValue([blocked(1, '09:00', '10:00'), blocked(2, '14:00', '15:00')]).text).toBe(
      '2',
    );
    expect(blockedValue([blocked(1, '11:00', '10:00')]).changed).toBe(false);
    expect(blockedValue([blocked(1, '09:00', '10:00', [])]).changed).toBe(false);
  });

  it('reads the subjects, the professors and the overlap', () => {
    expect(subjectsValue(0, 0)).toEqual({ text: 'Todas', changed: false });
    expect(subjectsValue(1, 1).text).toBe('1 quitada, 1 fija');
    expect(subjectsValue(2, 0).text).toBe('2 quitadas');
    expect(professorsValue(0).text).toBe('Ninguno');
    expect(professorsValue(2)).toEqual({ text: '2', changed: false });
    expect(overlapValue(0)).toEqual({ text: 'No', changed: false });
    expect(overlapValue(1).text).toBe('1 materia');
    expect(overlapValue(3).text).toBe('3 materias');
  });
});

describe('counts', () => {
  const settings: ScheduleSettings = {
    ...NO_SETTINGS,
    sort: 'EARLIEST_EXIT',
    maxFreeMinutes: 360,
    blockedTimes: [blocked(1, '09:00', '10:00')],
    droppedSubjectIds: ['s1'],
  };

  it('counts the highlighted rows, the hours included', () => {
    expect(changedCount(NO_SETTINGS, ANY)).toBe(0);
    expect(changedCount(settings, { desde: null, hasta: '15:00' })).toBe(5);
  });

  it('knows when there is something temporary to clear', () => {
    expect(hasTemporarySettings(NO_SETTINGS)).toBe(false);
    expect(hasTemporarySettings({ ...NO_SETTINGS, overlapSubjectIds: ['s1'] })).toBe(true);
  });

  it('writes the summary line', () => {
    expect(summaryLine(12, 48, 5)).toBe('12 de 48 opciones, con 5 ajustes');
    expect(summaryLine(1, 1, 1)).toBe('1 de 1 opción, con 1 ajuste');
    expect(summaryLine(48, 48, 0)).toBe('48 de 48 opciones');
  });
});

describe('toRequest', () => {
  it('sends every setting and leaves out the blocked times being fixed', () => {
    const request = toRequest({
      sort: 'LATEST_ENTRY',
      maxFreeMinutes: 0,
      blockedTimes: [blocked(4, '11:00', '10:00'), blocked(7, '14:00', '15:00', ['Martes'])],
      droppedSubjectIds: ['s1'],
      pinned: [{ offeringId: 'o2', subjectId: 's2', materia: 'Redes', seccion: '3' }],
      overlapSubjectIds: ['s3'],
    });

    expect(request.body).toEqual({
      sort: 'LATEST_ENTRY',
      maxFreeMinutes: 0,
      blockedTimes: [{ desde: '14:00', hasta: '15:00', dias: ['Martes'] }],
      droppedSubjectIds: ['s1'],
      pinnedOfferingIds: ['o2'],
      overlapSubjectIds: ['s3'],
    });
    expect(request.blockedIds).toEqual([7]);
  });
});

describe('causes', () => {
  const settings: ScheduleSettings = {
    ...NO_SETTINGS,
    maxFreeMinutes: 120,
    blockedTimes: [blocked(3, '12:00', '13:00'), blocked(5, '14:00', '15:00', ['Lunes', 'Miércoles'])],
    pinned: [{ offeringId: 'o9', subjectId: 's9', materia: 'Redes', seccion: '3' }],
  };
  const context = { hours: { desde: '08:00', hasta: '13:00' }, settings, blockedIds: [3, 5] };

  it('names each cause the way the panel names it', () => {
    expect(causeLabel(filter({ kind: 'HOURS_FROM' }), context)).toBe('Entro después de 8:00');
    expect(causeLabel(filter({ kind: 'HOURS_TO' }), context)).toBe('Salgo antes de 13:00');
    expect(causeLabel(filter({ kind: 'MAX_FREE' }), context)).toBe(
      'Hasta 2 h libres a la semana',
    );
    expect(
      causeLabel(filter({ kind: 'MAX_FREE' }), {
        ...context,
        settings: { ...settings, maxFreeMinutes: 0 },
      }),
    ).toBe('Ninguna hora libre, sin huecos');
    expect(causeLabel(filter({ kind: 'BLOCKED_TIME', index: 0 }), context)).toBe(
      'Horas apartadas de 12:00 a 13:00, lunes a viernes',
    );
    expect(causeLabel(filter({ kind: 'BLOCKED_TIME', index: 1 }), context)).toBe(
      'Horas apartadas de 14:00 a 15:00, lunes y miércoles',
    );
    expect(causeLabel(filter({ kind: 'PINNED', offeringId: 'o9' }), context)).toBe(
      'Grupo 3 fijo de Redes',
    );
  });

  it('says how many options come back', () => {
    expect(causeHint(filter({ totalWithout: 9 }))).toBe('Sin este ajuste hay 9 opciones');
    expect(causeHint(filter({ totalWithout: 1 }))).toBe('Sin este ajuste hay 1 opción');
  });

  it('notes the rows that leave zero options', () => {
    expect(
      rowZeroNotes([
        filter({ kind: 'HOURS_TO' }),
        filter({ kind: 'BLOCKED_TIME', index: 0 }),
      ]),
    ).toEqual({ hours: 'Deja 0 opciones', blocked: 'Una deja 0 opciones' });
    expect(rowZeroNotes([])).toEqual({});
  });

  it('drops one side of the range', () => {
    expect(rangeWithout({ desde: '08:00', hasta: '13:00' }, 'HOURS_TO')).toEqual({
      desde: '08:00',
      hasta: null,
    });
    expect(rangeWithout({ desde: '08:00', hasta: '13:00' }, 'HOURS_FROM')).toEqual({
      desde: null,
      hasta: '13:00',
    });
  });

  it('joins the days of a blocked time', () => {
    expect(daysPhrase(['Viernes', 'Martes', 'Jueves'])).toBe('martes, jueves y viernes');
    expect(daysPhrase(['Lunes'])).toBe('lunes');
  });
});
