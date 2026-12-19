import type { Shift } from './auth.js';

/** Un profesor de una materia en los resultados de búsqueda. */
export interface ProfessorRef {
  professorId: string;
  nombre: string;
}

/** Una materia encontrada por la búsqueda del catálogo. */
export interface SubjectSearchResult {
  subjectId: string;
  clave: string;
  materia: string;
  creditos: number | null;
  profesores: ProfessorRef[];
}

/** Respuesta de `GET /api/catalog/subjects`. */
export interface SubjectSearchResponse {
  plan: string;
  query: string;
  subjects: SubjectSearchResult[];
}

/** Una materia del carrito del alumno. */
export interface SelectedSubject {
  subjectId: string;
  clave: string;
  materia: string;
  creditos: number | null;
}

/** Profesores excluidos de una materia seleccionada. */
export interface SubjectExclusions {
  subjectId: string;
  profesores: ProfessorRef[];
}

/** Rango de horas del alumno. `null` significa sin límite. */
export interface HourRange {
  /** «Entro después de»: `HH:MM` en media hora. */
  desde: string | null;
  /** «Salgo antes de»: `HH:MM` en media hora. */
  hasta: string | null;
}

/** Cuerpo y respuesta de `PUT /api/preferences/hours`. */
export type HourRangePayload = HourRange;

/** Respuesta de `GET /api/preferences` (también la consume US-05). */
export interface PreferencesResponse {
  selectedSubjects: SelectedSubject[];
  exclusions: SubjectExclusions[];
  hours: HourRange;
  /** Derivado del rango; se elimina junto con el turno. */
  shift: Shift;
}

/** Respuesta de agregar una materia al carrito. */
export interface SelectionResponse {
  subjectId: string;
}

/** Respuesta de excluir/habilitar un profesor. */
export interface ExclusionResponse {
  subjectId: string;
  professorId: string;
}

/** Cuerpo y respuesta de `PUT /api/preferences/shift`. */
export interface ShiftPayload {
  shift: Shift;
}
