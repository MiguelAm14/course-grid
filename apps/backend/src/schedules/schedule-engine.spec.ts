import { describe, expect, it } from 'vitest';
import {
  applyBlockedTimes,
  applyExclusions,
  applyHourRange,
  countCombinations,
  generateCombinations,
  hasConflict,
  overlaps,
  resolveOverlaps,
  sortCombinations,
  weekBounds,
  weeklyFreeMinutes,
} from './schedule-engine.js';
import type {
  EngineOffering,
  EngineSession,
  EngineSubject,
} from './schedule-engine.js';

function session(
  weekday: string,
  startMin: number,
  endMin: number,
  classroom = 'A-1',
): EngineSession {
  return { weekday, startMin, endMin, classroom };
}

function offering(
  id: string,
  subjectId: string,
  clave: string,
  section: string,
  professorId: string,
  professor: string,
  sessions: EngineSession[],
): EngineOffering {
  return {
    id,
    subjectId,
    clave,
    materia: `Materia ${clave}`,
    seccion: section,
    professorId,
    profesor: professor,
    sessions,
  };
}

function subject(clave: string, offerings: EngineOffering[]): EngineSubject {
  return { subjectId: `subject-${clave}`, clave, offerings };
}

describe('overlaps', () => {
  it('detects overlapping ranges on the same day', () => {
    expect(
      overlaps(session('MONDAY', 540, 600), session('MONDAY', 570, 630)),
    ).toBe(true);
    expect(
      overlaps(session('MONDAY', 540, 600), session('MONDAY', 500, 540)),
    ).toBe(false);
  });

  it('treats touching ranges as non-overlapping (half-open)', () => {
    expect(
      overlaps(session('MONDAY', 540, 600), session('MONDAY', 600, 660)),
    ).toBe(false);
    expect(
      overlaps(session('MONDAY', 600, 660), session('MONDAY', 540, 600)),
    ).toBe(false);
  });

  it('ignores different weekdays', () => {
    expect(
      overlaps(session('MONDAY', 540, 600), session('TUESDAY', 540, 600)),
    ).toBe(false);
  });
});

describe('hasConflict', () => {
  const chosen = offering(
    'offering-1',
    'subject-1',
    'MAT101',
    'A',
    'p1',
    'Ana',
    [session('MONDAY', 540, 600), session('WEDNESDAY', 660, 720)],
  );

  it('detects a conflict against any session of the chosen offering', () => {
    const candidate = offering(
      'offering-2',
      'subject-2',
      'FIS201',
      'A',
      'p2',
      'Beto',
      [session('WEDNESDAY', 690, 750)],
    );

    expect(hasConflict([chosen], candidate)).toBe(true);
  });

  it('allows a candidate without overlaps', () => {
    const candidate = offering(
      'offering-3',
      'subject-2',
      'FIS201',
      'B',
      'p2',
      'Beto',
      [session('TUESDAY', 540, 600)],
    );

    expect(hasConflict([chosen], candidate)).toBe(false);
  });
});

describe('applyHourRange', () => {
  const early = offering('o-e', 's1', 'MAT101', 'A', 'p1', 'Ana', [
    session('MONDAY', 420, 480),
  ]);
  const mixed = offering('o-x', 's1', 'MAT101', 'B', 'p1', 'Ana', [
    session('MONDAY', 540, 600),
    session('WEDNESDAY', 840, 900),
  ]);
  const late = offering('o-l', 's1', 'MAT101', 'C', 'p1', 'Ana', [
    session('TUESDAY', 780, 840),
  ]);
  const offerings = [early, mixed, late];
  const ids = (list: EngineOffering[]) => list.map((item) => item.id);

  it('keeps every section when both limits are null', () => {
    expect(
      ids(applyHourRange(offerings, { startMin: null, endMin: null })),
    ).toEqual(['o-e', 'o-x', 'o-l']);
  });

  it('keeps sections that end by the exit limit (the old morning shift)', () => {
    expect(
      ids(applyHourRange(offerings, { startMin: null, endMin: 900 })),
    ).toEqual(['o-e', 'o-x', 'o-l']);
    expect(
      ids(applyHourRange(offerings, { startMin: null, endMin: 840 })),
    ).toEqual(['o-e', 'o-l']);
  });

  it('keeps sections that start from the entry limit (the old afternoon shift)', () => {
    expect(
      ids(applyHourRange(offerings, { startMin: 720, endMin: null })),
    ).toEqual(['o-l']);
  });

  it('checks every session of the section against both limits', () => {
    expect(
      ids(applyHourRange(offerings, { startMin: 480, endMin: 900 })),
    ).toEqual(['o-x', 'o-l']);
    expect(
      ids(applyHourRange(offerings, { startMin: 480, endMin: 870 })),
    ).toEqual(['o-l']);
  });

  it('accepts sessions that touch the limits exactly', () => {
    expect(
      ids(applyHourRange([early], { startMin: 420, endMin: 480 })),
    ).toEqual(['o-e']);
  });
});

describe('applyExclusions', () => {
  it('removes offerings whose professor was excluded', () => {
    const ana = offering('o-1', 's1', 'MAT101', 'A', 'p1', 'Ana', [
      session('MONDAY', 540, 600),
    ]);
    const beto = offering('o-2', 's1', 'MAT101', 'B', 'p2', 'Beto', [
      session('MONDAY', 600, 660),
    ]);

    expect(applyExclusions([ana, beto], new Set(['p1']))).toEqual([beto]);
  });
});

describe('generateCombinations', () => {
  it('returns one section per subject in a deterministic order', () => {
    const fisA = offering(
      'fis-a',
      'subject-FIS201',
      'FIS201',
      'A',
      'p1',
      'Ana',
      [session('TUESDAY', 540, 600)],
    );
    const fisB = offering(
      'fis-b',
      'subject-FIS201',
      'FIS201',
      'B',
      'p2',
      'Beto',
      [session('WEDNESDAY', 540, 600)],
    );
    const matA = offering(
      'mat-a',
      'subject-MAT101',
      'MAT101',
      'A',
      'p1',
      'Ana',
      [session('THURSDAY', 540, 600)],
    );
    const matB = offering(
      'mat-b',
      'subject-MAT101',
      'MAT101',
      'B',
      'p2',
      'Beto',
      [session('FRIDAY', 540, 600)],
    );

    const subjects = [
      subject('MAT101', [matA, matB]),
      subject('FIS201', [fisA, fisB]),
    ];

    const combinations = generateCombinations(subjects);

    expect(combinations).toHaveLength(4);
    expect(
      combinations.map((combo) => combo.map((item) => item.id).join(',')),
    ).toEqual(['fis-a,mat-a', 'fis-a,mat-b', 'fis-b,mat-a', 'fis-b,mat-b']);

    for (const combo of combinations) {
      expect(combo).toHaveLength(2);
    }

    expect(generateCombinations(subjects)).toEqual(combinations);
  });

  it('discards combinations with overlapping sessions', () => {
    const fisA = offering(
      'fis-a',
      'subject-FIS201',
      'FIS201',
      'A',
      'p1',
      'Ana',
      [session('MONDAY', 570, 615)],
    );
    const fisB = offering(
      'fis-b',
      'subject-FIS201',
      'FIS201',
      'B',
      'p2',
      'Beto',
      [session('TUESDAY', 540, 600)],
    );
    const matA = offering(
      'mat-a',
      'subject-MAT101',
      'MAT101',
      'A',
      'p1',
      'Ana',
      [session('MONDAY', 540, 600)],
    );
    const matB = offering(
      'mat-b',
      'subject-MAT101',
      'MAT101',
      'B',
      'p2',
      'Beto',
      [session('MONDAY', 600, 660)],
    );

    const combinations = generateCombinations([
      subject('MAT101', [matA, matB]),
      subject('FIS201', [fisA, fisB]),
    ]);

    expect(
      combinations.map((combo) => combo.map((item) => item.id).join(',')),
    ).toEqual(['fis-b,mat-a', 'fis-b,mat-b']);
  });

  it('returns no combinations when a subject has no offerings', () => {
    const matA = offering(
      'mat-a',
      'subject-MAT101',
      'MAT101',
      'A',
      'p1',
      'Ana',
      [session('MONDAY', 540, 600)],
    );

    expect(
      generateCombinations([subject('MAT101', [matA]), subject('FIS201', [])]),
    ).toEqual([]);
  });
});

describe('countCombinations', () => {
  const a1 = offering('a1', 's-A', 'AAA', '1', 'p1', 'Ana', [
    session('MONDAY', 540, 600),
  ]);
  const a2 = offering('a2', 's-A', 'AAA', '2', 'p1', 'Ana', [
    session('MONDAY', 600, 660),
  ]);
  const b1 = offering('b1', 's-B', 'BBB', '1', 'p2', 'Beto', [
    session('MONDAY', 540, 600),
  ]);
  const b2 = offering('b2', 's-B', 'BBB', '2', 'p2', 'Beto', [
    session('TUESDAY', 540, 600),
  ]);

  it('matches the number of generated combinations', () => {
    const subjects = [subject('AAA', [a1, a2]), subject('BBB', [b1, b2])];

    expect(countCombinations(subjects)).toBe(
      generateCombinations(subjects).length,
    );
    expect(countCombinations(subjects)).toBe(3);
  });

  it('is zero when a subject has no sections', () => {
    expect(countCombinations([subject('AAA', [a1]), subject('BBB', [])])).toBe(
      0,
    );
  });

  it('is zero when there are no subjects, like the generator', () => {
    expect(countCombinations([])).toBe(generateCombinations([]).length);
  });
});

describe('weeklyFreeMinutes and weekBounds', () => {
  const one = offering('o1', 's1', 'AAA', '1', 'p1', 'Ana', [
    session('MONDAY', 420, 480),
    session('MONDAY', 540, 600),
    session('TUESDAY', 600, 660),
  ]);
  const two = offering('o2', 's2', 'BBB', '1', 'p2', 'Beto', [
    session('MONDAY', 570, 630),
    session('FRIDAY', 780, 840),
  ]);

  it('sums the gaps between merged intervals of each day', () => {
    // Monday: 07:00-08:00, 09:00-10:30 (merged) -> one 60 min gap.
    expect(weeklyFreeMinutes([one, two])).toBe(60);
  });

  it('counts nothing for a single block per day', () => {
    expect(weeklyFreeMinutes([two])).toBe(0);
  });

  it('does not create free time out of overlapping classes', () => {
    const left = offering('l', 's1', 'AAA', '1', 'p1', 'Ana', [
      session('MONDAY', 540, 660),
    ]);
    const right = offering('r', 's2', 'BBB', '1', 'p2', 'Beto', [
      session('MONDAY', 600, 720),
    ]);

    expect(weeklyFreeMinutes([left, right])).toBe(0);
  });

  it('does not count the night between two days as free time', () => {
    const evening = offering('e', 's1', 'AAA', '1', 'p1', 'Ana', [
      session('MONDAY', 1200, 1260),
      session('TUESDAY', 420, 480),
      session('FRIDAY', 420, 480),
    ]);

    expect(weeklyFreeMinutes([evening])).toBe(0);
  });

  it('finds the earliest start and the latest end of the week', () => {
    expect(weekBounds([one, two])).toEqual({ firstStart: 420, lastEnd: 840 });
  });
});

describe('sortCombinations', () => {
  const early = offering('early', 's1', 'AAA', '1', 'p1', 'Ana', [
    session('MONDAY', 420, 480),
    session('MONDAY', 540, 600),
  ]);
  const late = offering('late', 's1', 'AAA', '2', 'p1', 'Ana', [
    session('MONDAY', 660, 720),
  ]);
  const tight = offering('tight', 's1', 'AAA', '3', 'p1', 'Ana', [
    session('MONDAY', 480, 540),
  ]);
  const tied = offering('tied', 's1', 'AAA', '4', 'p1', 'Ana', [
    session('MONDAY', 480, 540),
  ]);
  const list = [[early], [late], [tight], [tied]];
  const ids = (combos: EngineOffering[][]) => combos.map(([o]) => o.id);

  it('keeps the input order without a criterion', () => {
    expect(ids(sortCombinations(list, null))).toEqual([
      'early',
      'late',
      'tight',
      'tied',
    ]);
  });

  it('orders by the earliest weekly exit', () => {
    expect(ids(sortCombinations(list, 'EARLIEST_EXIT'))).toEqual([
      'tight',
      'tied',
      'early',
      'late',
    ]);
  });

  it('orders by the latest weekly entry, latest first', () => {
    expect(ids(sortCombinations(list, 'LATEST_ENTRY'))).toEqual([
      'late',
      'tight',
      'tied',
      'early',
    ]);
  });

  it('orders by the least weekly free time and keeps ties stable', () => {
    expect(ids(sortCombinations(list, 'LEAST_FREE'))).toEqual([
      'late',
      'tight',
      'tied',
      'early',
    ]);
  });

  it('does not change the input list', () => {
    const copy = [...list];
    sortCombinations(list, 'EARLIEST_EXIT');
    expect(list).toEqual(copy);
  });
});

describe('applyBlockedTimes', () => {
  const monMorning = offering('o-1', 's1', 'AAA', '1', 'p1', 'Ana', [
    session('MONDAY', 540, 600),
  ]);
  const monAfternoon = offering('o-2', 's1', 'AAA', '2', 'p1', 'Ana', [
    session('MONDAY', 840, 900),
  ]);
  const tueAfternoon = offering('o-3', 's1', 'AAA', '3', 'p1', 'Ana', [
    session('TUESDAY', 840, 900),
  ]);
  const all = [monMorning, monAfternoon, tueAfternoon];
  const ids = (list: EngineOffering[]) => list.map((item) => item.id);
  const allDays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];

  it('removes sections with a class that touches the blocked time', () => {
    const blocked = [{ startMin: 840, endMin: 900, weekdays: allDays }];

    expect(ids(applyBlockedTimes(all, blocked))).toEqual(['o-1']);
  });

  it('only blocks the chosen days', () => {
    const blocked = [{ startMin: 840, endMin: 900, weekdays: ['MONDAY'] }];

    expect(ids(applyBlockedTimes(all, blocked))).toEqual(['o-1', 'o-3']);
  });

  it('does not block a class that ends exactly when the time starts', () => {
    const blocked = [{ startMin: 900, endMin: 960, weekdays: allDays }];

    expect(ids(applyBlockedTimes(all, blocked))).toEqual(['o-1', 'o-2', 'o-3']);
  });

  it('does not block a class that starts exactly when the time ends', () => {
    const blocked = [{ startMin: 780, endMin: 840, weekdays: allDays }];

    expect(ids(applyBlockedTimes(all, blocked))).toEqual(['o-1', 'o-2', 'o-3']);
  });

  it('blocks a partial overlap', () => {
    const blocked = [{ startMin: 570, endMin: 630, weekdays: allDays }];

    expect(ids(applyBlockedTimes(all, blocked))).toEqual(['o-2', 'o-3']);
  });

  it('applies every blocked time and ignores an empty list', () => {
    const blocked = [
      { startMin: 540, endMin: 600, weekdays: allDays },
      { startMin: 840, endMin: 900, weekdays: ['TUESDAY'] },
    ];

    expect(ids(applyBlockedTimes(all, blocked))).toEqual(['o-2']);
    expect(ids(applyBlockedTimes(all, []))).toEqual(['o-1', 'o-2', 'o-3']);
  });
});

describe('maximum free time', () => {
  const a1 = offering('a1', 's-A', 'AAA', '1', 'p1', 'Ana', [
    session('MONDAY', 420, 480),
  ]);
  const b1 = offering('b1', 's-B', 'BBB', '1', 'p2', 'Beto', [
    session('MONDAY', 480, 540),
  ]);
  const b2 = offering('b2', 's-B', 'BBB', '2', 'p2', 'Beto', [
    session('MONDAY', 600, 660),
  ]);
  const b3 = offering('b3', 's-B', 'BBB', '3', 'p2', 'Beto', [
    session('MONDAY', 780, 840),
  ]);
  const subjects = [subject('AAA', [a1]), subject('BBB', [b1, b2, b3])];
  const ids = (list: EngineOffering[][]) =>
    list.map((combo) => combo.map((item) => item.id).join(','));

  it('does not limit anything without a maximum', () => {
    expect(generateCombinations(subjects)).toHaveLength(3);
    expect(
      generateCombinations(subjects, { maxFreeMinutes: null }),
    ).toHaveLength(3);
  });

  it('keeps only the combinations without gaps for zero', () => {
    expect(ids(generateCombinations(subjects, { maxFreeMinutes: 0 }))).toEqual([
      'a1,b1',
    ]);
  });

  it('keeps the combinations whose weekly free time is at most the maximum', () => {
    expect(
      ids(generateCombinations(subjects, { maxFreeMinutes: 119 })),
    ).toEqual(['a1,b1']);
    expect(
      ids(generateCombinations(subjects, { maxFreeMinutes: 120 })),
    ).toEqual(['a1,b1', 'a1,b2']);
    expect(
      ids(generateCombinations(subjects, { maxFreeMinutes: 360 })),
    ).toEqual(['a1,b1', 'a1,b2', 'a1,b3']);
  });

  it('counts with the same rule as the generator', () => {
    for (const maxFreeMinutes of [null, 0, 120, 360]) {
      expect(countCombinations(subjects, { maxFreeMinutes })).toBe(
        generateCombinations(subjects, { maxFreeMinutes }).length,
      );
    }
  });
});

describe('overlap in the extra hour', () => {
  // Gestión de proyectos: Monday to Thursday 12:00-13:00, Friday 12:00-14:00.
  const gestion = offering('gps', 's-GPS', 'GPS', '1', 'p1', 'Ana', [
    session('MONDAY', 720, 780),
    session('TUESDAY', 720, 780),
    session('WEDNESDAY', 720, 780),
    session('THURSDAY', 720, 780),
    session('FRIDAY', 720, 840),
  ]);
  const marked = new Set(['s-GPS']);
  const none = new Set<string>();

  function fridayClass(id: string, startMin: number, endMin: number) {
    return offering(id, `s-${id}`, id.toUpperCase(), '1', 'p2', 'Beto', [
      session('FRIDAY', startMin, endMin),
    ]);
  }

  describe('resolveOverlaps', () => {
    it('reports nothing when no sessions overlap', () => {
      const free = fridayClass('x', 840, 900);

      expect(resolveOverlaps([gestion, free], marked)).toEqual({
        valid: true,
        overlaps: [],
      });
    });

    it('lets a complete class take the extra hour of a marked long session', () => {
      const other = fridayClass('x', 780, 840);

      expect(resolveOverlaps([gestion, other], marked)).toEqual({
        valid: true,
        overlaps: [
          {
            subjectId: 's-GPS',
            materia: 'Materia GPS',
            otherSubjectId: 's-x',
            weekday: 'FRIDAY',
            startMin: 780,
            endMin: 840,
            minutes: 60,
          },
        ],
      });
    });

    it('does not allow it when the subject is not marked', () => {
      const other = fridayClass('x', 780, 840);

      expect(resolveOverlaps([gestion, other], none).valid).toBe(false);
    });

    it('does not allow an overlap that leaves less than one hour', () => {
      const whole = fridayClass('x', 720, 840);
      const later = fridayClass('y', 750, 840);

      expect(resolveOverlaps([gestion, whole], marked).valid).toBe(false);
      expect(resolveOverlaps([gestion, later], marked).valid).toBe(false);
    });

    it('never overlaps a session of one hour', () => {
      const other = offering('x', 's-x', 'X', '1', 'p2', 'Beto', [
        session('MONDAY', 750, 810),
      ]);

      expect(resolveOverlaps([gestion, other], marked).valid).toBe(false);
    });

    it('lets a 3 hour session lose up to 2 hours across two classes', () => {
      const long = offering('long', 's-L', 'LNG', '1', 'p1', 'Ana', [
        session('MONDAY', 600, 780),
      ]);
      const first = offering('a', 's-a', 'A', '1', 'p2', 'Beto', [
        session('MONDAY', 660, 720),
      ]);
      const second = offering('b', 's-b', 'B', '1', 'p3', 'Carla', [
        session('MONDAY', 720, 780),
      ]);
      const third = offering('c', 's-c', 'C', '1', 'p4', 'Dani', [
        session('MONDAY', 600, 630),
      ]);
      const set = new Set(['s-L']);

      const two = resolveOverlaps([long, first, second], set);
      expect(two.valid).toBe(true);
      expect(two.overlaps.map((item) => item.minutes)).toEqual([60, 60]);
      expect(resolveOverlaps([long, first, second, third], set).valid).toBe(
        false,
      );
    });

    it('requires the other class to be complete', () => {
      const wide = offering('wide', 's-w', 'W', '1', 'p2', 'Beto', [
        session('FRIDAY', 780, 840),
        session('MONDAY', 720, 780),
      ]);

      // The other class also overlaps Monday's session of the marked subject,
      // so it would lose time in two places.
      expect(resolveOverlaps([gestion, wide], marked).valid).toBe(false);
    });

    it('does not let one class overlap two sessions at once', () => {
      const first = offering('m1', 's-m1', 'M1', '1', 'p1', 'Ana', [
        session('FRIDAY', 720, 840),
      ]);
      const second = offering('m2', 's-m2', 'M2', '1', 'p2', 'Beto', [
        session('FRIDAY', 840, 960),
      ]);
      const between = offering('t', 's-t', 'T', '1', 'p3', 'Carla', [
        session('FRIDAY', 780, 900),
      ]);

      expect(
        resolveOverlaps([first, second, between], new Set(['s-m1', 's-m2']))
          .valid,
      ).toBe(false);
    });

    it('does not allow the other class to overlap another class too', () => {
      const x = fridayClass('x', 780, 840);
      const y = fridayClass('y', 780, 840);

      expect(resolveOverlaps([gestion, x, y], marked).valid).toBe(false);
    });

    it('charges the time to one subject when both are marked', () => {
      const second = offering('sec', 's-SEC', 'SEC', '1', 'p2', 'Beto', [
        session('FRIDAY', 780, 900),
      ]);

      const result = resolveOverlaps(
        [gestion, second],
        new Set(['s-GPS', 's-SEC']),
      );

      expect(result.valid).toBe(true);
      expect(result.overlaps).toHaveLength(1);
      expect(result.overlaps[0].minutes).toBe(60);
    });

    it('treats every subject as marked for a saved schedule', () => {
      const other = fridayClass('x', 780, 840);

      expect(resolveOverlaps([gestion, other], null).valid).toBe(true);
      expect(resolveOverlaps([gestion, other], null).overlaps).toHaveLength(1);
    });

    it('lists the overlaps of a combination that is not valid', () => {
      const whole = fridayClass('x', 720, 840);

      expect(resolveOverlaps([gestion, whole], null).overlaps.length).toBe(1);
    });
  });

  describe('search with marked subjects', () => {
    const takesExtraHour = fridayClass('x', 780, 840);
    const takesWholeSession = fridayClass('x2', 720, 840);
    const elsewhere = fridayClass('y', 900, 960);

    const gps = subject('GPS', [gestion]);
    gps.subjectId = 's-GPS';
    const other = subject('XXX', [
      takesExtraHour,
      takesWholeSession,
      elsewhere,
    ]);

    it('changes nothing without marked subjects (the rule of always)', () => {
      expect(generateCombinations([gps, other])).toHaveLength(1);
      expect(
        generateCombinations([gps, other], { overlapSubjectIds: none }),
      ).toHaveLength(1);
    });

    it('adds the combination that uses the extra hour, in the same order', () => {
      const combos = generateCombinations([gps, other], {
        overlapSubjectIds: marked,
      });

      expect(combos.map((combo) => combo.map((item) => item.id))).toEqual([
        ['gps', 'x'],
        ['gps', 'y'],
      ]);
    });

    it('counts like the generator', () => {
      expect(
        countCombinations([gps, other], { overlapSubjectIds: marked }),
      ).toBe(2);
    });

    it('does not count the lost time as free time', () => {
      const tight = weeklyFreeMinutes([
        gestion,
        takesExtraHour,
        fridayClass('z', 840, 900),
      ]);

      expect(tight).toBe(0);
      // Without gaps only the option that takes the extra hour is left: the
      // other one would leave 60 free minutes before 15:00.
      expect(
        generateCombinations([gps, other], {
          overlapSubjectIds: marked,
          maxFreeMinutes: 0,
        }).map((combo) => combo.map((item) => item.id)),
      ).toEqual([['gps', 'x']]);
    });

    it('applies the rule to each marked subject separately', () => {
      const second = offering('sec', 's-SEC', 'SEC', '1', 'p1', 'Ana', [
        session('MONDAY', 900, 1080),
      ]);
      const secOther = offering('sx', 's-sx', 'SX', '1', 'p2', 'Beto', [
        session('MONDAY', 960, 1020),
      ]);
      const subjects = [
        gps,
        subject('SEC', [second]),
        subject('SX', [secOther]),
      ];
      subjects[1].subjectId = 's-SEC';
      subjects[2].subjectId = 's-sx';
      const fri = subject('XXX', [takesExtraHour]);
      subjects.push(fri);

      expect(
        countCombinations(subjects, {
          overlapSubjectIds: new Set(['s-GPS', 's-SEC']),
        }),
      ).toBe(1);
      expect(
        countCombinations(subjects, { overlapSubjectIds: new Set(['s-GPS']) }),
      ).toBe(0);
    });

    it('matches a brute force over every choice of sections', () => {
      const a1 = offering('a1', 's-A', 'AAA', '1', 'p1', 'Ana', [
        session('MONDAY', 600, 780),
      ]);
      const a2 = offering('a2', 's-A', 'AAA', '2', 'p1', 'Ana', [
        session('MONDAY', 840, 900),
      ]);
      const b1 = offering('b1', 's-B', 'BBB', '1', 'p2', 'Beto', [
        session('MONDAY', 660, 720),
      ]);
      const b2 = offering('b2', 's-B', 'BBB', '2', 'p2', 'Beto', [
        session('MONDAY', 700, 760),
      ]);
      const c1 = offering('c1', 's-C', 'CCC', '1', 'p3', 'Carla', [
        session('MONDAY', 720, 780),
      ]);
      const subjects = [
        { subjectId: 's-A', clave: 'AAA', offerings: [a1, a2] },
        { subjectId: 's-B', clave: 'BBB', offerings: [b1, b2] },
        { subjectId: 's-C', clave: 'CCC', offerings: [c1] },
      ];
      const set = new Set(['s-A']);
      const expected = [
        [a1, b1, c1],
        [a1, b2, c1],
        [a2, b1, c1],
        [a2, b2, c1],
      ].filter((combo) => resolveOverlaps(combo, set).valid);
      const noOverlapAtAll = (combo: EngineOffering[]) =>
        resolveOverlaps(combo, set).overlaps.length === 0;

      expect(expected.some(noOverlapAtAll)).toBe(true);
      expect(
        generateCombinations(subjects, { overlapSubjectIds: set }).map(
          (combo) => combo.map((item) => item.id).join(','),
        ),
      ).toEqual(
        expected.map((combo) => combo.map((item) => item.id).join(',')),
      );
    });
  });
});
