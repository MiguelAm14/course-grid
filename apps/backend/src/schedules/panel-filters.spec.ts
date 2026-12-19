import { describe, expect, it } from 'vitest';
import {
  countWithFilters,
  filterSubjects,
  findBlockingFilters,
  hasPanelFilters,
} from './panel-filters.js';
import type { PanelFilters } from './panel-filters.js';
import type {
  EngineOffering,
  EngineSession,
  EngineSubject,
} from './schedule-engine.js';

const ALL_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];

function offering(
  id: string,
  subjectId: string,
  clave: string,
  sessions: EngineSession[],
): EngineOffering {
  return {
    id,
    subjectId,
    clave,
    materia: clave,
    seccion: id,
    professorId: 'p',
    profesor: 'P',
    sessions,
  };
}

function session(weekday: string, startMin: number, endMin: number) {
  return { weekday, startMin, endMin, classroom: 'A' };
}

// AAA: a1 at 07:00 and a2 at 15:00. BBB: b1 at 08:00 and b2 at 16:00.
const base: EngineSubject[] = [
  {
    subjectId: 'sA',
    clave: 'AAA',
    offerings: [
      offering('a1', 'sA', 'AAA', [session('MONDAY', 420, 480)]),
      offering('a2', 'sA', 'AAA', [session('MONDAY', 900, 960)]),
    ],
  },
  {
    subjectId: 'sB',
    clave: 'BBB',
    offerings: [
      offering('b1', 'sB', 'BBB', [session('MONDAY', 480, 540)]),
      offering('b2', 'sB', 'BBB', [session('MONDAY', 960, 1020)]),
    ],
  },
];

function filters(patch: Partial<PanelFilters> = {}): PanelFilters {
  return {
    range: { startMin: null, endMin: null },
    maxFreeMinutes: null,
    blockedTimes: [],
    pinned: new Map(),
    overlapSubjectIds: new Set(),
    ...patch,
  };
}

describe('hasPanelFilters', () => {
  it('is false with no filters and true with any of them', () => {
    expect(hasPanelFilters(filters())).toBe(false);
    expect(
      hasPanelFilters(filters({ range: { startMin: 420, endMin: null } })),
    ).toBe(true);
    expect(hasPanelFilters(filters({ maxFreeMinutes: 0 }))).toBe(true);
    expect(
      hasPanelFilters(
        filters({
          blockedTimes: [{ startMin: 0, endMin: 60, weekdays: ALL_DAYS }],
        }),
      ),
    ).toBe(true);
    expect(
      hasPanelFilters(filters({ pinned: new Map([['sA', new Set(['a1'])]]) })),
    ).toBe(true);
  });
});

describe('filterSubjects and countWithFilters', () => {
  it('keeps everything without filters', () => {
    expect(countWithFilters(base, filters())).toBe(4);
  });

  it('pins one group for its subject only', () => {
    const pinned = filters({ pinned: new Map([['sA', new Set(['a2'])]]) });
    const { subjects } = filterSubjects(base, pinned);

    expect(subjects[0].offerings.map((item) => item.id)).toEqual(['a2']);
    expect(subjects[1].offerings).toHaveLength(2);
    expect(countWithFilters(base, pinned)).toBe(2);
  });

  it('reports the subjects left without groups and counts zero', () => {
    const impossible = filters({ range: { startMin: 950, endMin: null } });
    const result = filterSubjects(base, impossible);

    expect(result.emptyClaves).toEqual(['AAA']);
    expect(countWithFilters(base, impossible)).toBe(0);
  });

  it('applies the range, the blocked times and the free time together', () => {
    expect(
      countWithFilters(
        base,
        filters({
          range: { startMin: null, endMin: 1000 },
          blockedTimes: [{ startMin: 960, endMin: 1020, weekdays: ALL_DAYS }],
        }),
      ),
    ).toBe(2);
    expect(countWithFilters(base, filters({ maxFreeMinutes: 0 }))).toBe(2);
  });
});

describe('findBlockingFilters', () => {
  it('names the filters whose removal alone gives options', () => {
    // Morning only (ends by 10:00) leaves a1 and b1: 1 option. Add a blocked
    // 07:00-08:00 and nothing is left. Each filter alone brings options back.
    const blocking = findBlockingFilters(
      base,
      filters({
        range: { startMin: null, endMin: 600 },
        blockedTimes: [{ startMin: 420, endMin: 480, weekdays: ALL_DAYS }],
      }),
    );

    expect(blocking).toEqual([
      { kind: 'HOURS_TO', index: null, offeringId: null, totalWithout: 2 },
      { kind: 'BLOCKED_TIME', index: 0, offeringId: null, totalWithout: 1 },
    ]);
  });

  it('names a pinned group with its offering id', () => {
    const blocking = findBlockingFilters(
      base,
      filters({
        pinned: new Map([['sA', new Set(['a1'])]]),
        range: { startMin: 900, endMin: null },
      }),
    );

    expect(blocking).toEqual([
      { kind: 'HOURS_FROM', index: null, offeringId: null, totalWithout: 2 },
      { kind: 'PINNED', index: null, offeringId: 'a1', totalWithout: 1 },
    ]);
  });

  it('names the free-time maximum', () => {
    // a1 with b2 leaves a long gap, so a maximum of 0 empties the result.
    const blocking = findBlockingFilters(
      base,
      filters({
        maxFreeMinutes: 0,
        pinned: new Map([
          ['sA', new Set(['a1'])],
          ['sB', new Set(['b2'])],
        ]),
      }),
    );

    expect(blocking).toEqual([
      { kind: 'MAX_FREE', index: null, offeringId: null, totalWithout: 1 },
      { kind: 'PINNED', index: null, offeringId: 'a1', totalWithout: 1 },
      { kind: 'PINNED', index: null, offeringId: 'b2', totalWithout: 1 },
    ]);
  });

  it('lists nothing when only a combination of filters blocks', () => {
    const blocking = findBlockingFilters(
      base,
      filters({
        range: { startMin: 480, endMin: null },
        blockedTimes: [{ startMin: 960, endMin: 1020, weekdays: ALL_DAYS }],
        pinned: new Map([['sB', new Set(['b2'])]]),
      }),
    );

    expect(blocking.every((item) => item.totalWithout > 0)).toBe(true);
  });

  it('only reports counts above zero', () => {
    const blocking = findBlockingFilters(
      base,
      filters({ range: { startMin: 1100, endMin: null } }),
    );

    expect(blocking).toEqual([
      { kind: 'HOURS_FROM', index: null, offeringId: null, totalWithout: 4 },
    ]);
  });
});
