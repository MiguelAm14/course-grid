import { describe, expect, it } from 'vitest';
import {
  applyExclusions,
  applyShift,
  generateCombinations,
  hasConflict,
  overlaps,
  SHIFT_CUTOFF_MINUTES,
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

describe('applyShift', () => {
  const morning = offering('o-m', 's1', 'MAT101', 'A', 'p1', 'Ana', [
    session('MONDAY', 480, 540),
  ]);
  const mixed = offering('o-x', 's1', 'MAT101', 'B', 'p1', 'Ana', [
    session('MONDAY', 540, 600),
    session('WEDNESDAY', 840, 900),
  ]);
  const afternoon = offering('o-a', 's1', 'MAT101', 'C', 'p1', 'Ana', [
    session('TUESDAY', 780, 840),
  ]);
  const offerings = [morning, mixed, afternoon];

  it('defines the noon cutoff', () => {
    expect(SHIFT_CUTOFF_MINUTES).toBe(720);
  });

  it('keeps only sections whose sessions start before noon for MORNING', () => {
    expect(applyShift(offerings, 'MORNING').map((item) => item.id)).toEqual([
      'o-m',
    ]);
  });

  it('keeps only sections whose sessions start at noon or later for AFTERNOON', () => {
    expect(applyShift(offerings, 'AFTERNOON').map((item) => item.id)).toEqual([
      'o-a',
    ]);
  });

  it('keeps every section for ANY', () => {
    expect(applyShift(offerings, 'ANY').map((item) => item.id)).toEqual([
      'o-m',
      'o-x',
      'o-a',
    ]);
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
