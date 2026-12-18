import type { SubjectSearchResult } from '@course-grid/shared';

export interface SubjectFilterContext {
  approvedIds: ReadonlySet<string>;
  selectedIds: ReadonlySet<string>;
}

export interface FoundSubject extends SubjectSearchResult {
  inSelection: boolean;
}

export interface SubjectFilterResult {
  results: FoundSubject[];
  /** Approved subjects that match the query but are not listed. */
  hiddenApprovedCount: number;
}

/** Lower case, without accents and trimmed, to compare what the student types. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function byClave(a: { clave: string }, b: { clave: string }): number {
  return a.clave.localeCompare(b.clave);
}

/**
 * Presentation-only search over the plan catalogue: by name or key, ignoring
 * case and accents. Approved subjects are hidden. It validates nothing about
 * prerequisites or credits (constitution, Principle III).
 */
export function filterSubjects(
  catalog: SubjectSearchResult[],
  query: string,
  { approvedIds, selectedIds }: SubjectFilterContext,
): SubjectFilterResult {
  const needle = normalizeText(query);
  const matching = [...catalog]
    .sort(byClave)
    .filter(
      (subject) =>
        needle === '' ||
        normalizeText(subject.materia).includes(needle) ||
        normalizeText(subject.clave).includes(needle),
    );
  const visible = matching.filter((subject) => !approvedIds.has(subject.subjectId));

  return {
    results: visible.map((subject) => ({
      ...subject,
      inSelection: selectedIds.has(subject.subjectId),
    })),
    hiddenApprovedCount: matching.length - visible.length,
  };
}

/** «Pendientes de tu plan»: not approved and not yet selected, by key. */
export function pendingSuggestions(
  catalog: SubjectSearchResult[],
  approvedIds: ReadonlySet<string>,
  selectedIds: ReadonlySet<string>,
): SubjectSearchResult[] {
  return [...catalog]
    .sort(byClave)
    .filter(
      (subject) =>
        !approvedIds.has(subject.subjectId) && !selectedIds.has(subject.subjectId),
    );
}
