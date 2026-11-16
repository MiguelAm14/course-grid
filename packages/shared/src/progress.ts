/** Una materia de la retícula con su estado de aprobación. */
export interface ProgressSubject {
  subjectId: string;
  clave: string;
  materia: string;
  creditos: number | null;
  approved: boolean;
}

/** Respuesta de `GET /api/progress/subjects`. */
export interface ProgressResponse {
  plan: string;
  subjects: ProgressSubject[];
}

/** Cuerpo de `PUT /api/progress/subjects/:subjectId/approval`. */
export interface UpdateApprovalRequest {
  approved: boolean;
}

/** Respuesta de `PUT /api/progress/subjects/:subjectId/approval`. */
export interface ApprovalResponse {
  subjectId: string;
  approved: boolean;
}
