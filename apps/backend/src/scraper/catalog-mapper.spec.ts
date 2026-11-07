import type { CourseOffering } from '@course-grid/shared';
import { describe, expect, it } from 'vitest';
import { Weekday } from '../generated/prisma/client.js';
import { normalizeOfferings, toMinutes, toWeekday } from './catalog-mapper.js';

function offering(overrides: Partial<CourseOffering> = {}): CourseOffering {
  return {
    materia: 'Cálculo Diferencial',
    profesor: 'Juan Pérez',
    clave: 'MAT101',
    seccion: 'A',
    horarios: [
      {
        dia: 'Lunes',
        horaInicio: '09:00',
        horaFin: '10:30',
        salon: 'A-201',
      },
    ],
    creditos: null,
    ultimaActualizacion: '2026-11-06T00:00:00.000Z',
    ...overrides,
  };
}

describe('toMinutes', () => {
  it('converts HH:MM to minutes from midnight', () => {
    expect(toMinutes('09:00')).toBe(540);
    expect(toMinutes('9:05')).toBe(545);
    expect(toMinutes('00:00')).toBe(0);
    expect(toMinutes('24:00')).toBe(1440);
  });

  it('rejects malformed or out-of-range values', () => {
    expect(toMinutes('')).toBeNull();
    expect(toMinutes('09:60')).toBeNull();
    expect(toMinutes('25:00')).toBeNull();
    expect(toMinutes('9-10')).toBeNull();
  });
});

describe('toWeekday', () => {
  it('maps Spanish labels to the Prisma enum', () => {
    expect(toWeekday('Lunes')).toBe(Weekday.MONDAY);
    expect(toWeekday('Miércoles')).toBe(Weekday.WEDNESDAY);
    expect(toWeekday('Viernes')).toBe(Weekday.FRIDAY);
  });

  it('returns null for unknown labels', () => {
    expect(toWeekday('Sábado')).toBeNull();
  });
});

describe('normalizeOfferings', () => {
  it('converts sessions to minutes and weekdays', () => {
    const result = normalizeOfferings([offering()]);

    expect(result.offerings).toHaveLength(1);
    expect(result.offerings[0].sessions).toEqual([
      {
        weekday: Weekday.MONDAY,
        startMin: 540,
        endMin: 630,
        classroom: 'A-201',
      },
    ]);
    expect(result.skippedSessions).toBe(0);
    expect(result.skippedOfferings).toBe(0);
  });

  it('deduplicates offerings by clave, profesor and sección', () => {
    const result = normalizeOfferings([
      offering(),
      offering({
        horarios: [
          {
            dia: 'Martes',
            horaInicio: '09:00',
            horaFin: '10:30',
            salon: 'A-201',
          },
        ],
      }),
    ]);

    expect(result.offerings).toHaveLength(1);
    expect(result.offerings[0].sessions).toHaveLength(2);
  });

  it('drops duplicated sessions', () => {
    const session = {
      dia: 'Lunes' as const,
      horaInicio: '09:00',
      horaFin: '10:30',
      salon: 'A-201',
    };

    const result = normalizeOfferings([
      offering({ horarios: [session, { ...session }] }),
    ]);

    expect(result.offerings[0].sessions).toHaveLength(1);
  });

  it('drops invalid sessions and counts them', () => {
    const result = normalizeOfferings([
      offering({
        horarios: [
          {
            dia: 'Lunes',
            horaInicio: '10:00',
            horaFin: '09:00',
            salon: 'A-201',
          },
          {
            dia: 'Sábado' as never,
            horaInicio: '09:00',
            horaFin: '10:00',
            salon: 'A-201',
          },
          {
            dia: 'Lunes',
            horaInicio: '11:00',
            horaFin: '12:00',
            salon: '',
          },
        ],
      }),
    ]);

    expect(result.offerings).toHaveLength(0);
    expect(result.skippedSessions).toBe(3);
    expect(result.skippedOfferings).toBe(1);
  });

  it('drops offerings without clave, profesor or sección', () => {
    const result = normalizeOfferings([
      offering({ clave: '   ' }),
      offering({ profesor: '' }),
      offering({ seccion: '' }),
    ]);

    expect(result.offerings).toHaveLength(0);
    expect(result.skippedOfferings).toBe(3);
  });

  it('returns a deterministic order', () => {
    const result = normalizeOfferings([
      offering({ clave: 'ZZZ', seccion: 'B' }),
      offering({ clave: 'AAA', seccion: 'A' }),
      offering({ clave: 'AAA', seccion: 'B' }),
    ]);

    expect(
      result.offerings.map((item) => `${item.clave}-${item.seccion}`),
    ).toEqual(['AAA-A', 'AAA-B', 'ZZZ-B']);
  });
});
