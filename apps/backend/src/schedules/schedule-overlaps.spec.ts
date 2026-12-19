import { describe, expect, it } from 'vitest';
import { describeOverlaps } from './schedule-overlaps.js';
import type { EngineOffering } from './schedule-engine.js';

function offering(
  id: string,
  subjectId: string,
  sessions: Array<[string, number, number]>,
): EngineOffering {
  return {
    id,
    subjectId,
    clave: id.toUpperCase(),
    materia: `Materia ${id}`,
    seccion: '1',
    professorId: 'p',
    profesor: 'P',
    sessions: sessions.map(([weekday, startMin, endMin]) => ({
      weekday,
      startMin,
      endMin,
      classroom: 'A',
    })),
  };
}

describe('describeOverlaps', () => {
  const gestion = offering('gps', 's-gps', [['FRIDAY', 720, 840]]);
  const other = offering('x', 's-x', [['FRIDAY', 780, 840]]);

  it('is empty when nothing overlaps', () => {
    const apart = offering('y', 's-y', [['FRIDAY', 900, 960]]);

    expect(describeOverlaps([gestion, apart], new Set(['s-gps']))).toEqual([]);
  });

  it('names the subject, the day, the interval and the minutes', () => {
    expect(describeOverlaps([gestion, other], new Set(['s-gps']))).toEqual([
      {
        subjectId: 's-gps',
        materia: 'Materia gps',
        otherSubjectId: 's-x',
        dia: 'Viernes',
        horaInicio: '13:00',
        horaFin: '14:00',
        minutos: 60,
      },
    ]);
  });

  it('describes a saved schedule without knowing the marked subjects', () => {
    expect(describeOverlaps([gestion, other], null)).toHaveLength(1);
  });
});
