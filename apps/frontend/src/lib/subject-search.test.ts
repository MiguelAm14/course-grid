import { describe, expect, it } from 'vitest';
import type { SubjectSearchResult } from '@course-grid/shared';
import { filterSubjects, pendingSuggestions } from './subject-search';

function subject(id: string, clave: string, materia: string): SubjectSearchResult {
  return { subjectId: id, clave, materia, creditos: 4, profesores: [] };
}

const catalog = [
  subject('s3', 'QUI201', 'Química orgánica'),
  subject('s1', 'MAT101', 'Cálculo diferencial'),
  subject('s2', 'MAT102', 'Cálculo integral'),
  subject('s4', 'FIS101', 'Física'),
];

const none = { approvedIds: new Set<string>(), selectedIds: new Set<string>() };

describe('filterSubjects', () => {
  it('matches by name ignoring case and accents', () => {
    const { results } = filterSubjects(catalog, 'CALCULO', none);

    expect(results.map((r) => r.subjectId)).toEqual(['s1', 's2']);
    expect(filterSubjects(catalog, 'quimica', none).results.map((r) => r.subjectId)).toEqual(['s3']);
  });

  it('matches by key', () => {
    expect(filterSubjects(catalog, 'mat10', none).results.map((r) => r.clave)).toEqual([
      'MAT101',
      'MAT102',
    ]);
  });

  it('returns everything, in key order, for an empty query', () => {
    expect(filterSubjects(catalog, '  ', none).results.map((r) => r.clave)).toEqual([
      'FIS101',
      'MAT101',
      'MAT102',
      'QUI201',
    ]);
  });

  it('hides approved subjects and counts the ones hidden by the query', () => {
    const { results, hiddenApprovedCount } = filterSubjects(catalog, 'calculo', {
      ...none,
      approvedIds: new Set(['s1', 's4']),
    });

    expect(results.map((r) => r.subjectId)).toEqual(['s2']);
    expect(hiddenApprovedCount).toBe(1);
  });

  it('flags subjects already in the selection', () => {
    const { results } = filterSubjects(catalog, 'calculo', {
      ...none,
      selectedIds: new Set(['s2']),
    });

    expect(results.map((r) => [r.subjectId, r.inSelection])).toEqual([
      ['s1', false],
      ['s2', true],
    ]);
  });
});

describe('pendingSuggestions', () => {
  it('lists subjects neither approved nor selected, by key', () => {
    const suggestions = pendingSuggestions(
      catalog,
      new Set(['s4']),
      new Set(['s1']),
    );

    expect(suggestions.map((s) => s.clave)).toEqual(['MAT102', 'QUI201']);
  });
});
