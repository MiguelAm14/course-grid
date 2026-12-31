import { describe, expect, it, vi } from 'vitest';
import type { PreferencesResponse } from '@course-grid/shared';
import type { PreferencesService } from '../preferences/preferences.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SchedulesService } from './schedules.service.js';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const SUBJECTS = 8;
const GROUPS = 5;

/**
 * A synthetic catalog shaped like the worst case of the real one (about 5
 * active groups per subject): 8 subjects, 5 groups each, three one-hour
 * sessions per group spread over the week. The times come from a small
 * deterministic generator so every run sees the same data.
 */
function buildCatalog(sessionsPerGroup = 3, sessionMinutes = 60) {
  let seed = 7;
  const next = (limit: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % limit;
  };

  const selectedSubjects: PreferencesResponse['selectedSubjects'] = [];
  const offerings = [];

  for (let subject = 0; subject < SUBJECTS; subject += 1) {
    selectedSubjects.push({
      subjectId: `subject-${subject}`,
      clave: `MAT${subject}`,
      materia: `Materia ${subject}`,
      creditos: 5,
    });

    for (let group = 0; group < GROUPS; group += 1) {
      const days = new Set<number>();
      while (days.size < sessionsPerGroup) {
        days.add(next(DAYS.length));
      }

      offerings.push({
        id: `offering-${subject}-${group}`,
        subjectId: `subject-${subject}`,
        section: String(group),
        professor: { id: `professor-${subject}`, name: `Profesor ${subject}` },
        sessions: [...days].map((day) => {
          const startMin = (7 + next(12)) * 60;
          return {
            weekday: DAYS[day],
            startMin,
            endMin: startMin + sessionMinutes,
            classroom: 'A-1',
          };
        }),
      });
    }
  }

  return { selectedSubjects, offerings };
}

function buildService(
  hours: PreferencesResponse['hours'],
  sessionsPerGroup = 3,
  sessionMinutes = 60,
) {
  const { selectedSubjects, offerings } = buildCatalog(
    sessionsPerGroup,
    sessionMinutes,
  );
  const prisma = {
    courseOffering: { findMany: vi.fn().mockResolvedValue(offerings) },
  };
  const preferences = {
    getPreferences: vi.fn().mockResolvedValue({
      selectedSubjects,
      exclusions: [],
      hours,
    } satisfies PreferencesResponse),
  };

  return new SchedulesService(
    prisma as unknown as PrismaService,
    preferences as unknown as PreferencesService,
  );
}

/**
 * Runs the generation three times and keeps the fastest: the other test files
 * run in parallel, and a burst of load on one run says nothing about the
 * engine.
 */
async function timed<T>(run: () => Promise<T>) {
  let best = Infinity;
  let result!: T;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const start = performance.now();
    result = await run();
    best = Math.min(best, performance.now() - start);
  }

  return { result, ms: best };
}

describe('schedule generation performance (SC-001)', () => {
  it('answers in under a second with 8 subjects and no filters', async () => {
    const service = buildService({ desde: null, hasta: null });

    const { result, ms } = await timed(() =>
      service.generate('user-1', 'a', { sort: 'LEAST_FREE' }),
    );

    expect(result.total).toBeGreaterThan(0);
    expect(ms).toBeLessThan(1000);
  });

  it('answers in under a second with every filter active', async () => {
    const service = buildService({ desde: '07:00', hasta: '20:00' });

    const { result, ms } = await timed(() =>
      service.generate('user-1', 'a', {
        sort: 'EARLIEST_EXIT',
        maxFreeMinutes: 600,
        blockedTimes: [
          { startMin: 840, endMin: 900, weekdays: DAYS },
          { startMin: 720, endMin: 780, weekdays: ['FRIDAY'] },
        ],
        droppedSubjectIds: ['subject-7'],
      }),
    );

    expect(result.totalWithoutFilters).toBeGreaterThanOrEqual(result.total);
    expect(ms).toBeLessThan(1000);
  });

  it('answers in under a second when the filters leave nothing and the causes are counted', async () => {
    const service = buildService({ desde: '09:00', hasta: '18:00' });

    const { result, ms } = await timed(() =>
      service.generate('user-1', 'a', {
        maxFreeMinutes: 0,
        blockedTimes: [
          { startMin: 600, endMin: 660, weekdays: DAYS },
          { startMin: 780, endMin: 840, weekdays: DAYS },
        ],
        pinnedOfferingIds: ['offering-0-0', 'offering-1-0'],
      }),
    );

    expect(result.total).toBe(0);
    expect(ms).toBeLessThan(1000);
  });

  it('answers in under a second when few groups collide (the largest search)', async () => {
    // One session per group leaves almost no conflicts: close to the 5^8
    // combinations a student with 8 subjects of 5 groups could face.
    const service = buildService({ desde: null, hasta: null }, 1);

    const { result, ms } = await timed(() =>
      service.generate('user-1', 'a', {
        sort: 'LEAST_FREE',
        maxFreeMinutes: 900,
      }),
    );

    expect(result.total).toBeGreaterThan(10_000);
    expect(ms).toBeLessThan(1000);
  });

  it('answers in under a second with the overlap allowed in two subjects', async () => {
    // Two-hour sessions, so the marked subjects may take a class in their extra
    // hour. The overlap widens the search and every leaf with an overlap is
    // checked as a whole.
    const service = buildService({ desde: null, hasta: null }, 1, 120);

    const { result, ms } = await timed(() =>
      service.generate('user-1', 'a', {
        sort: 'LEAST_FREE',
        overlapSubjectIds: ['subject-0', 'subject-1'],
        blockedTimes: [{ startMin: 1140, endMin: 1200, weekdays: DAYS }],
        maxFreeMinutes: 1200,
      }),
    );

    expect(
      result.combinations.some(
        (combination) => combination.overlaps.length > 0,
      ),
    ).toBe(true);
    expect(ms).toBeLessThan(1000);
  });
});
