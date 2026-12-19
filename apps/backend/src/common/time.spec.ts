import { describe, expect, it } from 'vitest';
import { formatMinutes, parseHalfHour } from './time.js';

describe('parseHalfHour', () => {
  it('reads HH:MM values on a half hour as minutes since midnight', () => {
    expect(parseHalfHour('00:00')).toBe(0);
    expect(parseHalfHour('07:00')).toBe(420);
    expect(parseHalfHour('13:30')).toBe(810);
    expect(parseHalfHour('24:00')).toBe(1440);
  });

  it('rejects values that are not on a half hour', () => {
    expect(parseHalfHour('07:15')).toBeNull();
    expect(parseHalfHour('07:45')).toBeNull();
  });

  it('rejects malformed or out-of-range values', () => {
    expect(parseHalfHour('7:00')).toBeNull();
    expect(parseHalfHour('25:00')).toBeNull();
    expect(parseHalfHour('24:30')).toBeNull();
    expect(parseHalfHour('')).toBeNull();
    expect(parseHalfHour('abc')).toBeNull();
  });
});

describe('formatMinutes', () => {
  it('formats minutes as HH:MM', () => {
    expect(formatMinutes(0)).toBe('00:00');
    expect(formatMinutes(810)).toBe('13:30');
  });
});
