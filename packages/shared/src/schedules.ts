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

/** Cuerpo de `POST /api/schedules/generate`. */
export interface GenerateSchedulesRequest {
  limit?: number;
}

/** Respuesta de `POST /api/schedules/generate`. */
export interface ScheduleGenerationResponse {
  combinations: ScheduleCombination[];
  total: number;
  returned: number;
  truncated: boolean;
  emptyReason: string | null;
}
