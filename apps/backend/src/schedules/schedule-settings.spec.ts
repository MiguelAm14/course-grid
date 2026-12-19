import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseScheduleSettings } from './schedule-settings.js';

describe('parseScheduleSettings', () => {
  it('treats a missing body or empty body as no settings', () => {
    const empty = {
      limit: undefined,
      sort: null,
      maxFreeMinutes: null,
      blockedTimes: [],
      droppedSubjectIds: [],
      pinnedOfferingIds: [],
      overlapSubjectIds: [],
    };

    expect(parseScheduleSettings(undefined)).toEqual(empty);
    expect(parseScheduleSettings({})).toEqual(empty);
  });

  it('keeps a valid limit', () => {
    expect(parseScheduleSettings({ limit: 5 }).limit).toBe(5);
  });

  it.each([0, -1, 1.5, '5', null])('rejects the limit %j', (limit) => {
    expect(() => parseScheduleSettings({ limit })).toThrow(BadRequestException);
  });

  it.each(['EARLIEST_EXIT', 'LATEST_ENTRY', 'LEAST_FREE'] as const)(
    'accepts the sort %s',
    (sort) => {
      expect(parseScheduleSettings({ sort }).sort).toBe(sort);
    },
  );

  it('accepts a null sort as no sort', () => {
    expect(parseScheduleSettings({ sort: null }).sort).toBeNull();
  });

  it.each(['SHORTEST', 1, ''])('rejects the sort %j', (sort) => {
    expect(() => parseScheduleSettings({ sort })).toThrow(BadRequestException);
  });
});

describe('parseScheduleSettings: free time', () => {
  it.each([0, 60, 2400])('accepts %s minutes', (maxFreeMinutes) => {
    expect(parseScheduleSettings({ maxFreeMinutes }).maxFreeMinutes).toBe(
      maxFreeMinutes,
    );
  });

  it('accepts null as no maximum', () => {
    expect(parseScheduleSettings({ maxFreeMinutes: null }).maxFreeMinutes).toBe(
      null,
    );
  });

  it.each([-1, 2401, 1.5, '60'])('rejects %j', (maxFreeMinutes) => {
    expect(() => parseScheduleSettings({ maxFreeMinutes })).toThrow(
      BadRequestException,
    );
  });
});

describe('parseScheduleSettings: blocked times', () => {
  it('turns days and hours into engine values', () => {
    const settings = parseScheduleSettings({
      blockedTimes: [
        { desde: '14:00', hasta: '15:30', dias: ['Lunes', 'Miércoles'] },
      ],
    });

    expect(settings.blockedTimes).toEqual([
      { startMin: 840, endMin: 930, weekdays: ['MONDAY', 'WEDNESDAY'] },
    ]);
  });

  it('means every day when the list of days is empty or missing', () => {
    const every = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];

    expect(
      parseScheduleSettings({
        blockedTimes: [{ desde: '14:00', hasta: '15:00', dias: [] }],
      }).blockedTimes[0].weekdays,
    ).toEqual(every);
    expect(
      parseScheduleSettings({
        blockedTimes: [{ desde: '14:00', hasta: '15:00' }],
      }).blockedTimes[0].weekdays,
    ).toEqual(every);
  });

  it('accepts exactly the maximum number of blocked times', () => {
    const blockedTimes = Array.from({ length: 10 }, () => ({
      desde: '14:00',
      hasta: '15:00',
      dias: [],
    }));

    expect(parseScheduleSettings({ blockedTimes }).blockedTimes).toHaveLength(
      10,
    );
  });

  it('rejects more than 10 blocked times', () => {
    const blockedTimes = Array.from({ length: 11 }, () => ({
      desde: '14:00',
      hasta: '15:00',
      dias: [],
    }));

    expect(() => parseScheduleSettings({ blockedTimes })).toThrow(
      BadRequestException,
    );
  });

  it.each([
    { desde: '14:15', hasta: '15:00', dias: [] },
    { desde: '15:00', hasta: '14:00', dias: [] },
    { desde: '14:00', hasta: '14:00', dias: [] },
    { desde: '14:00', hasta: 900, dias: [] },
    { desde: '14:00', hasta: '15:00', dias: ['Domingo'] },
    { desde: '14:00', hasta: '15:00', dias: ['Lunes', 'Lunes'] },
    { desde: '14:00', hasta: '15:00', dias: 'Lunes' },
    null,
  ])('rejects %j', (blocked) => {
    expect(() => parseScheduleSettings({ blockedTimes: [blocked] })).toThrow(
      BadRequestException,
    );
  });

  it('rejects blocked times that are not a list', () => {
    expect(() => parseScheduleSettings({ blockedTimes: {} })).toThrow(
      BadRequestException,
    );
  });
});

describe('parseScheduleSettings: dropped subjects and pinned groups', () => {
  it('keeps the lists of ids', () => {
    const settings = parseScheduleSettings({
      droppedSubjectIds: ['s1', 's2'],
      pinnedOfferingIds: ['o1'],
    });

    expect(settings.droppedSubjectIds).toEqual(['s1', 's2']);
    expect(settings.pinnedOfferingIds).toEqual(['o1']);
  });

  it('keeps the subjects marked for overlap, never marking any by default', () => {
    expect(parseScheduleSettings({}).overlapSubjectIds).toEqual([]);
    expect(
      parseScheduleSettings({ overlapSubjectIds: ['s1', 's2'] })
        .overlapSubjectIds,
    ).toEqual(['s1', 's2']);
  });

  it.each(['droppedSubjectIds', 'pinnedOfferingIds', 'overlapSubjectIds'])(
    'rejects repeated, empty or non-text ids in %s',
    (field) => {
      expect(() => parseScheduleSettings({ [field]: ['a', 'a'] })).toThrow(
        BadRequestException,
      );
      expect(() => parseScheduleSettings({ [field]: [''] })).toThrow(
        BadRequestException,
      );
      expect(() => parseScheduleSettings({ [field]: [1] })).toThrow(
        BadRequestException,
      );
      expect(() => parseScheduleSettings({ [field]: 'a' })).toThrow(
        BadRequestException,
      );
    },
  );
});
