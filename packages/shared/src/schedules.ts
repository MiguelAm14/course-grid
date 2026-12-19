import type { CourseSession } from './scraper.js';

/** Una sección dentro de una combinación de horario. */
export interface ScheduleSection {
  offeringId: string;
  subjectId: string;
  clave: string;
  materia: string;
  seccion: string;
  profesor: string;
  horarios: CourseSession[];
}

/** Una combinación válida (una sección por materia, sin empalmes). */
export interface ScheduleCombination {
  id: string;
  sections: ScheduleSection[];
}

/** Criterio para ordenar las combinaciones antes de limitarlas. */
export type ScheduleSort = 'EARLIEST_EXIT' | 'LATEST_ENTRY' | 'LEAST_FREE';

/** Cuerpo de `POST /api/schedules/generate`. */
export interface GenerateSchedulesRequest {
  limit?: number;
  /** Sin criterio (o `null`) se conserva el orden de siempre. */
  sort?: ScheduleSort | null;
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
