import type { ProfessorRef, SubjectExclusions } from '@course-grid/shared';

/**
 * The exclusions after excluding or including one professor, for the optimistic
 * update that Materias and Horarios share (FR-012).
 */
export function updateExclusions(
  current: SubjectExclusions[],
  subjectId: string,
  professor: ProfessorRef,
  excluded: boolean,
): SubjectExclusions[] {
  const group = current.find((entry) => entry.subjectId === subjectId);
  const others = current.filter((entry) => entry.subjectId !== subjectId);
  const kept = (group?.profesores ?? []).filter(
    (entry) => entry.professorId !== professor.professorId,
  );
  const profesores = excluded ? [...kept, professor] : kept;

  if (profesores.length === 0) {
    return others;
  }

  return [
    ...others,
    {
      subjectId,
      profesores: profesores.sort((a, b) => a.nombre.localeCompare(b.nombre)),
    },
  ];
}
