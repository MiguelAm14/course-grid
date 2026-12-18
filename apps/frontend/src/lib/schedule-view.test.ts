import { describe, expect, it } from 'vitest';
import type { CourseSession } from '@course-grid/shared';
import {
  autoName,
  combinationSignature,
  formatDuration,
  formatMinutes,
  hoursAxis,
  toBars,
  toFacts,
  toMinutes,
} from './schedule-view';
import type { ViewSection } from './schedule-view';

function session(
  dia: string,
  horaInicio: string,
  horaFin: string,
  salon = 'A-1',
): CourseSession {
  return { dia, horaInicio, horaFin, salon } as CourseSession;
}

function section(
  id: string,
  horarios: CourseSession[],
  overrides: Partial<ViewSection> = {},
): ViewSection {
  return {
    offeringId: `off-${id}`,
    subjectId: `sub-${id}`,
    clave: id.toUpperCase(),
    materia: `Materia ${id}`,
    seccion: 'A',
    profesor: 'Ana',
    horarios,
    ...overrides,
  };
}

describe('time helpers', () => {
  it('converts between HH:MM and minutes', () => {
    expect(toMinutes('07:30')).toBe(450);
    expect(formatMinutes(450)).toBe('07:30');
    expect(formatMinutes(14 * 60)).toBe('14:00');
  });

  it('formats durations', () => {
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(150)).toBe('2 h 30 min');
    expect(formatDuration(45)).toBe('45 min');
  });
});

describe('toBars', () => {
  it('draws one bar for consecutive days at the same time and room', () => {
    const bars = toBars([
      section('a', [
        session('Lunes', '10:00', '11:00'),
        session('Martes', '10:00', '11:00'),
        session('Miércoles', '10:00', '11:00'),
        session('Jueves', '10:00', '11:00'),
      ]),
    ]);

    expect(bars).toHaveLength(1);
    expect(bars[0]).toMatchObject({
      startDay: 0,
      endDay: 3,
      startMin: 600,
      endMin: 660,
      salon: 'A-1',
      subjectId: 'sub-a',
    });
  });

  it('splits non-consecutive days into separate bars', () => {
    const bars = toBars([
      section('a', [
        session('Lunes', '10:00', '11:00'),
        session('Miércoles', '10:00', '11:00'),
      ]),
    ]);

    expect(bars.map((bar) => [bar.startDay, bar.endDay])).toEqual([
      [0, 0],
      [2, 2],
    ]);
  });

  it('splits runs with a different time', () => {
    const bars = toBars([
      section('a', [
        session('Lunes', '10:00', '11:00'),
        session('Martes', '10:00', '11:00'),
        session('Miércoles', '12:00', '13:00'),
      ]),
    ]);

    expect(bars).toHaveLength(2);
    expect(bars[0]).toMatchObject({ startDay: 0, endDay: 1, startMin: 600 });
    expect(bars[1]).toMatchObject({ startDay: 2, endDay: 2, startMin: 720 });
  });
});

describe('toFacts', () => {
  const sections = [
    section('a', [
      session('Lunes', '07:00', '08:00'),
      session('Martes', '07:00', '08:00'),
    ]),
    section('b', [
      session('Lunes', '09:00', '10:00'),
      session('Martes', '08:00', '09:00'),
    ]),
    section('c', [session('Lunes', '12:30', '14:00')]),
  ];

  it('computes entry, exit and free time between classes', () => {
    const facts = toFacts(sections);

    expect(facts.entryMin).toBe(420);
    expect(facts.exitMin).toBe(840);
    // Monday: 08:00-09:00 and 10:00-12:30 -> 210 min; Tuesday has no gaps.
    expect(facts.freeMinutesWeekly).toBe(210);
    expect(facts.freeGapsByDay[0]).toEqual([
      [480, 540],
      [600, 750],
    ]);
    expect(facts.freeGapsByDay[1]).toEqual([]);
  });

  it('shows Monday to Friday and Saturday only when there are classes', () => {
    expect(toFacts(sections).days).toEqual([0, 1, 2, 3, 4]);

    const withSaturday = toFacts([
      section('s', [session('Sábado', '08:00', '10:00')]),
    ]);

    expect(withSaturday.days).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('handles a combination without sessions', () => {
    const facts = toFacts([section('x', [])]);

    expect(facts.entryMin).toBeNull();
    expect(facts.exitMin).toBeNull();
    expect(facts.freeMinutesWeekly).toBe(0);
  });
});

describe('hoursAxis', () => {
  it('spans whole hours and includes the exit time', () => {
    expect(hoursAxis(450, 830)).toEqual({ start: 420, end: 840 });
    expect(hoursAxis(420, 840)).toEqual({ start: 420, end: 840 });
  });
});

describe('autoName', () => {
  it('describes the exit time and free hours', () => {
    expect(autoName({ exitMin: 840, freeMinutesWeekly: 60 })).toBe(
      'Sales a las 14:00, 1 h libre',
    );
    expect(autoName({ exitMin: 780, freeMinutesWeekly: 0 })).toBe(
      'Sales a las 13:00, sin huecos',
    );
    expect(autoName({ exitMin: 900, freeMinutesWeekly: 150 })).toBe(
      'Sales a las 15:00, 2 h 30 min libres',
    );
    expect(autoName({ exitMin: 900, freeMinutesWeekly: 30 })).toBe(
      'Sales a las 15:00, 30 min libres',
    );
  });

  it('has a fallback without sessions', () => {
    expect(autoName({ exitMin: null, freeMinutesWeekly: 0 })).toBe(
      'Horario sin clases',
    );
  });
});

describe('combinationSignature', () => {
  it('does not depend on the order of the groups', () => {
    expect(combinationSignature(['b', 'a'])).toBe(
      combinationSignature(['a', 'b']),
    );
    expect(combinationSignature(['a'])).not.toBe(combinationSignature(['a', 'b']));
  });
});
