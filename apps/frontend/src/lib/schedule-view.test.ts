import { describe, expect, it } from 'vitest';
import type { CourseSession, ScheduleOverlap } from '@course-grid/shared';
import {
  autoName,
  combinationSignature,
  formatDuration,
  formatDayList,
  formatMinutes,
  formatPersonName,
  hoursAxis,
  sectionRooms,
  sectionTimes,
  overlapDetails,
  overlapSentence,
  subjectOverlapNote,
  toBars,
  toBlockedBands,
  toLostBands,
  withoutBlocked,
  toFacts,
  toFreeBands,
  toMinutes,
  toPreviewRange,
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
      'Sales a las 14:00, 1 h libre a la semana',
    );
    expect(autoName({ exitMin: 780, freeMinutesWeekly: 0 })).toBe(
      'Sales a las 13:00, sin huecos',
    );
    expect(autoName({ exitMin: 900, freeMinutesWeekly: 150 })).toBe(
      'Sales a las 15:00, 2 h 30 min libres a la semana',
    );
    expect(autoName({ exitMin: 900, freeMinutesWeekly: 30 })).toBe(
      'Sales a las 15:00, 30 min libres a la semana',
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

describe('toFreeBands', () => {
  it('joins the same free time on consecutive days into one band', () => {
    const gaps: Record<number, Array<[number, number]>> = {
      0: [[1080, 1140]],
      1: [[1080, 1140]],
      2: [[1080, 1140]],
      3: [[1080, 1140]],
      4: [],
    };

    expect(toFreeBands(gaps, [0, 1, 2, 3, 4])).toEqual([
      { key: '0-1080-1140', startDay: 0, endDay: 3, start: 1080, end: 1140 },
    ]);
  });

  it('keeps separate bands when the time changes or a day breaks the run', () => {
    const gaps: Record<number, Array<[number, number]>> = {
      0: [[600, 660]],
      1: [[660, 720]],
      2: [],
      3: [[600, 660]],
    };

    expect(
      toFreeBands(gaps, [0, 1, 2, 3, 4]).map((band) => [band.startDay, band.endDay, band.start]),
    ).toEqual([
      [0, 0, 600],
      [1, 1, 660],
      [3, 3, 600],
    ]);
  });
});

describe('toPreviewRange', () => {
  it('spans from the earliest entry to the latest exit of every option', () => {
    const early = [section('a', [session('Lunes', '07:00', '08:00')])];
    const late = [
      section('b', [session('Martes', '13:00', '14:30'), session('Sábado', '09:00', '10:00')]),
    ];

    expect(toPreviewRange([early, late])).toEqual({ firstHour: 7, lastHour: 15, days: 6 });
  });

  it('has no range without sessions', () => {
    expect(toPreviewRange([[section('a', [])]])).toBeNull();
  });
});

describe('legend formatting', () => {
  it('collapses runs of three or more days and keeps short runs as a list', () => {
    expect(formatDayList([0, 1, 2, 3, 4])).toBe('L–V');
    expect(formatDayList([0, 2])).toBe('L, Mi');
    expect(formatDayList([0, 1])).toBe('L, M');
    expect(formatDayList([4, 0, 1, 2])).toBe('L–Mi, V');
  });

  it('writes one line per meeting time', () => {
    const subject = section('a', [
      session('Lunes', '10:00', '11:00'),
      session('Martes', '10:00', '11:00'),
      session('Miércoles', '10:00', '11:00'),
      session('Viernes', '09:00', '11:00'),
    ]);

    expect(sectionTimes(subject)).toEqual(['L–Mi 10:00–11:00', 'V 9:00–11:00']);
  });

  it('gives one room, or each room with its days when it changes', () => {
    expect(
      sectionRooms(section('a', [session('Lunes', '10:00', '11:00', '19L')])),
    ).toEqual(['19L']);

    const split = section('b', [
      session('Lunes', '10:00', '11:00', '19L'),
      session('Martes', '10:00', '11:00', '19L'),
      session('Miércoles', '10:00', '11:00', '19J'),
      session('Jueves', '10:00', '11:00', '19J'),
      session('Viernes', '10:00', '11:00', '19L'),
    ]);
    expect(sectionRooms(split)).toEqual(['19L (L, M, V)', '19J (Mi, J)']);
  });

  it('writes the portal names with an initial capital', () => {
    expect(formatPersonName('DE AVILA SANCHEZ RICARDO')).toBe('De Avila Sanchez Ricardo');
    expect(formatPersonName('GARCIA DE LA CRUZ ANA')).toBe('Garcia de la Cruz Ana');
  });
});

describe('overlap marks', () => {
  // Gestión runs Monday to Thursday 12–13 and Friday 12–14; Sistemas takes
  // Friday 13–14 in full, so Gestión loses that hour (FR-019, FR-020).
  const gestion = section(
    'gps',
    [
      ...['Lunes', 'Martes', 'Miércoles', 'Jueves'].map((dia) => session(dia, '12:00', '13:00')),
      session('Viernes', '12:00', '14:00'),
    ],
    { materia: 'Gestión de Proyectos de Software' },
  );
  const sistemas = section(
    'so',
    ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'].map((dia) => session(dia, '13:00', '14:00')),
    { materia: 'Sistemas Operativos' },
  );
  const overlap: ScheduleOverlap = {
    subjectId: 'sub-gps',
    materia: 'Gestión de Proyectos de Software',
    otherSubjectId: 'sub-so',
    dia: 'Viernes',
    horaInicio: '13:00',
    horaFin: '14:00',
    minutos: 60,
  };

  it('splits the overlap day into its own bars, side by side', () => {
    const bars = toBars([gestion, sistemas], [overlap]);
    const summary = bars.map((bar) => `${bar.subjectId} ${bar.startDay}-${bar.endDay} ${bar.lane}`);

    expect(summary).toEqual([
      'sub-gps 0-3 null',
      'sub-so 0-3 null',
      'sub-gps 4-4 left',
      'sub-so 4-4 right',
    ]);
  });

  it('keeps the runs whole without overlaps', () => {
    expect(toBars([sistemas]).map((bar) => `${bar.startDay}-${bar.endDay} ${bar.lane}`)).toEqual([
      '0-4 null',
    ]);
  });

  it('places the lost time on its day', () => {
    expect(toLostBands([overlap])).toEqual([
      { key: 'sub-gps-Viernes-13:00', subjectId: 'sub-gps', day: 4, start: 780, end: 840 },
    ]);
  });

  it('says who loses time, when and to which subject', () => {
    const [detail] = overlapDetails([overlap], [gestion, sistemas]);

    expect(detail).toMatchObject({
      when: 'Viernes de 13:00 a 14:00',
      materia: 'Gestión de Proyectos de Software',
      loss: 'pierde 1 h por Sistemas Operativos',
    });
    expect(overlapSentence(detail)).toBe(
      'Viernes de 13:00 a 14:00: Gestión de Proyectos de Software pierde 1 h por Sistemas Operativos.',
    );
  });

  it('notes the loss under the subject that loses time only', () => {
    expect(subjectOverlapNote('sub-gps', [overlap])).toBe('Pierde 1 h el viernes, de 13:00 a 14:00');
    expect(subjectOverlapNote('sub-so', [overlap])).toBeNull();
  });
});

describe('blocked times', () => {
  const axis = { start: 7 * 60, end: 14 * 60 };

  it('draws a blocked time on every day as one band', () => {
    expect(toBlockedBands([{ desde: '09:00', hasta: '10:00', dias: [] }], [0, 1, 2, 3, 4], axis)).toEqual([
      { key: '0-0', startDay: 0, endDay: 4, start: 540, end: 600, label: 'Apartado, 9:00 a 10:00' },
    ]);
  });

  it('splits the band at the days left out and clips it to the calendar hours', () => {
    const bands = toBlockedBands(
      [{ desde: '13:00', hasta: '15:00', dias: ['Lunes', 'Martes', 'Jueves'] }],
      [0, 1, 2, 3, 4],
      axis,
    );

    expect(bands.map((band) => `${band.startDay}-${band.endDay} ${band.start}-${band.end}`)).toEqual([
      '0-1 780-840',
      '3-3 780-840',
    ]);
    expect(bands[0].label).toBe('Apartado, 13:00 a 15:00');
  });

  it('skips a blocked time outside the calendar hours', () => {
    expect(toBlockedBands([{ desde: '16:00', hasta: '17:00', dias: [] }], [0], axis)).toEqual([]);
  });

  it('takes the blocked time out of the free gaps', () => {
    const gaps = { 0: [[480, 660]] as Array<[number, number]>, 1: [[480, 540]] as Array<[number, number]> };

    expect(withoutBlocked(gaps, [{ desde: '09:00', hasta: '10:00', dias: ['Lunes'] }])).toEqual({
      0: [
        [480, 540],
        [600, 660],
      ],
      1: [[480, 540]],
    });
  });
});
