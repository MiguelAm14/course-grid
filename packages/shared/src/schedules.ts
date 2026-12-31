import type { CourseSession, DiaSemana } from './scraper.js';

/** Una sección dentro de una combinación de horario. */
export interface ScheduleSection {
  offeringId: string;
  subjectId: string;
  clave: string;
  materia: string;
  seccion: string;
  /** Para excluir al profesor desde la opción que se está viendo. */
  professorId: string;
  profesor: string;
  horarios: CourseSession[];
}

/**
 * Tiempo que una materia marcada pierde porque otra clase completa se empalma
 * con su sesión larga.
 */
export interface ScheduleOverlap {
  /** La materia que pierde tiempo. */
  subjectId: string;
  materia: string;
  /** La materia cuya clase se toma completa. */
  otherSubjectId: string;
  dia: DiaSemana;
  /** Tramo empalmado, `HH:MM`. */
  horaInicio: string;
  horaFin: string;
  minutos: number;
}

/**
 * Una combinación válida: una sección por materia, sin empalmes salvo los que
 * el alumno permitió en la hora extra de una materia marcada.
 */
export interface ScheduleCombination {
  id: string;
  sections: ScheduleSection[];
  /** Vacío cuando la combinación no usa el empalme. */
  overlaps: ScheduleOverlap[];
}

/** Criterio para ordenar las combinaciones antes de limitarlas. */
export type ScheduleSort = 'EARLIEST_EXIT' | 'LATEST_ENTRY' | 'LEAST_FREE';

/** Tramo de horas que el alumno quiere libre. */
export interface BlockedTime {
  /** `HH:MM` en punto o y media. */
  desde: string;
  /** `HH:MM` en punto o y media, posterior a `desde`. */
  hasta: string;
  /** Días con etiqueta en español; vacío significa todos los días. */
  dias: DiaSemana[];
}

/** Cuerpo de `POST /api/schedules/generate`. */
export interface GenerateSchedulesRequest {
  limit?: number;
  /** Sin criterio (o `null`) se conserva el orden de siempre. */
  sort?: ScheduleSort | null;
  /** Máximo de minutos libres a la semana; 0 es «sin huecos». */
  maxFreeMinutes?: number | null;
  /** Hasta 10 tramos que ninguna clase puede tocar. */
  blockedTimes?: BlockedTime[];
  /** Materias que se quitan de esta generación sin quitarlas de la selección. */
  droppedSubjectIds?: string[];
  /** Grupos fijados: solo se considera ese grupo para su materia. */
  pinnedOfferingIds?: string[];
  /**
   * Materias que aceptan empalme en la hora extra. Decisión del alumno: no
   * viene marcada por defecto ni se sugiere.
   */
  overlapSubjectIds?: string[];
}

/** Filtro del panel cuya sola eliminación devolvería opciones. */
export type BlockingFilterKind =
  | 'HOURS_FROM'
  | 'HOURS_TO'
  | 'MAX_FREE'
  | 'BLOCKED_TIME'
  | 'PINNED';

/** Un filtro activo que deja cero opciones y cuántas habría sin él. */
export interface BlockingFilter {
  kind: BlockingFilterKind;
  /** Posición del horario apartado, solo para `BLOCKED_TIME`. */
  index: number | null;
  /** Grupo fijado, solo para `PINNED`. */
  offeringId: string | null;
  totalWithout: number;
}

/** Respuesta de `POST /api/schedules/generate`. */
export interface ScheduleGenerationResponse {
  combinations: ScheduleCombination[];
  total: number;
  returned: number;
  truncated: boolean;
  emptyReason: string | null;
  /** Opciones que habría sin el rango ni los ajustes del panel. */
  totalWithoutFilters: number;
  /** Filtros que dejan cero opciones; vacío en cualquier otro caso. */
  blockingFilters: BlockingFilter[];
  /** Grupos fijados que ya no están activos en la oferta. */
  ignoredPinnedOfferingIds: string[];
}
