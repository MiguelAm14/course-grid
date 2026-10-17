/** Weekdays present in the source timetable grid. */
export type DiaSemana =
  | 'Lunes'
  | 'Martes'
  | 'Miércoles'
  | 'Jueves'
  | 'Viernes';

/** A single scheduled session of a course offering. */
export interface CourseSession {
  dia: DiaSemana;
  horaInicio: string;
  horaFin: string;
  salon: string;
}

/** A course group scraped from the timetable grid. */
export interface CourseOffering {
  materia: string;
  profesor: string;
  clave: string;
  seccion: string;
  horarios: CourseSession[];
  /** Not exposed by the source grid; reserved for the persistence layer. */
  creditos: number | null;
  ultimaActualizacion: string;
}

/** Hidden fields emitted by ASP.NET Web Forms that must be echoed on submit. */
export interface AspNetHiddenTokens {
  __VIEWSTATE: string;
  __VIEWSTATEGENERATOR: string;
  __EVENTVALIDATION: string;
}
