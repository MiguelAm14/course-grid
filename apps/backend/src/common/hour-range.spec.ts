import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  parseHourRange,
  rangeFromShift,
  shiftFromRange,
  toHourRange,
} from './hour-range.js';

describe('hour range conversions', () => {
  it('converts each old shift into a range', () => {
    expect(rangeFromShift('MORNING')).toEqual({
      earliestStartMin: null,
      latestEndMin: 900,
    });
    expect(rangeFromShift('AFTERNOON')).toEqual({
      earliestStartMin: 720,
      latestEndMin: null,
    });
    expect(rangeFromShift('ANY')).toEqual({
      earliestStartMin: null,
      latestEndMin: null,
    });
  });

  it('derives the shift only from the two ranges a shift can produce', () => {
    expect(shiftFromRange({ earliestStartMin: null, latestEndMin: 900 })).toBe(
      'MORNING',
    );
    expect(shiftFromRange({ earliestStartMin: 720, latestEndMin: null })).toBe(
      'AFTERNOON',
    );
    expect(shiftFromRange({ earliestStartMin: null, latestEndMin: null })).toBe(
      'ANY',
    );
    expect(shiftFromRange({ earliestStartMin: 420, latestEndMin: 900 })).toBe(
      'ANY',
    );
    expect(shiftFromRange({ earliestStartMin: null, latestEndMin: 840 })).toBe(
      'ANY',
    );
  });

  it('formats the stored range as HH:MM', () => {
    expect(toHourRange({ earliestStartMin: 420, latestEndMin: 900 })).toEqual({
      desde: '07:00',
      hasta: '15:00',
    });
    expect(toHourRange({ earliestStartMin: null, latestEndMin: null })).toEqual(
      {
        desde: null,
        hasta: null,
      },
    );
  });
});

describe('parseHourRange', () => {
  it('accepts valid ranges and open limits', () => {
    expect(parseHourRange({ desde: '07:00', hasta: '14:30' })).toEqual({
      earliestStartMin: 420,
      latestEndMin: 870,
    });
    expect(parseHourRange({ desde: null, hasta: '15:00' })).toEqual({
      earliestStartMin: null,
      latestEndMin: 900,
    });
    expect(parseHourRange({})).toEqual({
      earliestStartMin: null,
      latestEndMin: null,
    });
  });

  it.each([
    { desde: '07:15', hasta: null },
    { desde: '25:00', hasta: null },
    { desde: null, hasta: 900 },
    { desde: '', hasta: null },
  ])('rejects %j', (body) => {
    expect(() => parseHourRange(body)).toThrow(BadRequestException);
  });

  it('rejects a range whose entry is not before its exit', () => {
    expect(() => parseHourRange({ desde: '15:00', hasta: '14:00' })).toThrow(
      'anterior',
    );
    expect(() => parseHourRange({ desde: '14:00', hasta: '14:00' })).toThrow(
      BadRequestException,
    );
  });

  it('accepts a missing body as no limits', () => {
    expect(parseHourRange(undefined)).toEqual({
      earliestStartMin: null,
      latestEndMin: null,
    });
  });
});
