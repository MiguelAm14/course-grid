import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseScheduleSettings } from './schedule-settings.js';

describe('parseScheduleSettings', () => {
  it('treats a missing body or empty body as no settings', () => {
    expect(parseScheduleSettings(undefined)).toEqual({
      limit: undefined,
      sort: null,
    });
    expect(parseScheduleSettings({})).toEqual({
      limit: undefined,
      sort: null,
    });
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
