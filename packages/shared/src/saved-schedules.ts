import type { ScheduleOverlap } from './schedules.js';
import type { CourseSession } from './scraper.js';

/** Una sección reconstruida de un horario guardado. */
export interface SavedScheduleSection {
  offeringId: string;
  subjectId: string;
  clave: string;
  materia: string;
  seccion: string;
  profesor: string;
  horarios: CourseSession[];
  isActive: boolean;
}

/** Un horario guardado por el alumno. */
export interface SavedScheduleResponse {
  id: string;
  name: string;
  createdAt: string;
  sections: SavedScheduleSection[];
  /** Empalmes del horario; vacío si no tiene. */
  overlaps: ScheduleOverlap[];
}

/** Cuerpo de `POST /api/saved-schedules`. */
export interface SaveScheduleRequest {
  name: string;
  offeringIds: string[];
}

/** Cuerpo de `PATCH /api/saved-schedules/:id`. */
export interface RenameScheduleRequest {
  name: string;
}
