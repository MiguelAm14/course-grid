import { describe, expect, it } from 'vitest';
import {
  HALF_HOURS,
  HOUR_RANGE_PRESETS,
  formatHour,
  isOrderedRange,
  rangePhrase,
  sameRange,
} from './hour-range';

describe('hour range view', () => {
  it('offers every half hour from 7:00 to 22:00', () => {
    expect(HALF_HOURS[0]).toBe('07:00');
    expect(HALF_HOURS[1]).toBe('07:30');
    expect(HALF_HOURS.at(-1)).toBe('22:00');
    expect(HALF_HOURS).toHaveLength(31);
  });

  it('keeps the shortcuts the product owner set', () => {
    expect(HOUR_RANGE_PRESETS.map((preset) => [preset.label, preset.range])).toEqual([
      ['Mañana', { desde: null, hasta: '15:00' }],
      ['Tarde', { desde: '12:00', hasta: null }],
      ['Todo el día', { desde: null, hasta: null }],
    ]);
  });

  it('drops the leading zero of an hour', () => {
    expect(formatHour('07:30')).toBe('7:30');
    expect(formatHour('15:00')).toBe('15:00');
  });

  it('compares ranges by both sides', () => {
    expect(sameRange({ desde: null, hasta: '15:00' }, { desde: null, hasta: '15:00' })).toBe(true);
    expect(sameRange({ desde: null, hasta: '15:00' }, { desde: '07:00', hasta: '15:00' })).toBe(
      false,
    );
  });

  it('accepts open ranges and rejects an entry that is not before the exit', () => {
    expect(isOrderedRange({ desde: null, hasta: null })).toBe(true);
    expect(isOrderedRange({ desde: '16:00', hasta: null })).toBe(true);
    expect(isOrderedRange({ desde: '07:00', hasta: '15:00' })).toBe(true);
    expect(isOrderedRange({ desde: '15:00', hasta: '15:00' })).toBe(false);
    expect(isOrderedRange({ desde: '16:00', hasta: '15:00' })).toBe(false);
  });

  it('describes the range as a phrase for Inicio', () => {
    expect(rangePhrase({ desde: null, hasta: null })).toBe('a cualquier hora');
    expect(rangePhrase({ desde: null, hasta: '15:00' })).toBe('saliendo antes de las 15:00');
    expect(rangePhrase({ desde: '12:00', hasta: null })).toBe('entrando después de las 12:00');
    expect(rangePhrase({ desde: '07:00', hasta: '14:30' })).toBe('de 7:00 a 14:30');
  });
});
