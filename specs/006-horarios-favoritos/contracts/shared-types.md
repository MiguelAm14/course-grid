# Shared Type Contracts

**Feature**: `006-horarios-favoritos` | **Date**: 2026-11-29

Tipos que se agregan a `packages/shared/src/saved-schedules.ts` y se re-exportan
desde `packages/shared/src/index.ts` (Principio I). Reutiliza `CourseSession` de
`scraper.ts`.

```ts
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
}

/** Cuerpo de `POST /api/saved-schedules`. */
export interface SaveScheduleRequest {
  name: string;
  offeringIds: string[];
}
```

## Cambios en `packages/shared/src/index.ts`

```ts
export type {
  SaveScheduleRequest,
  SavedScheduleResponse,
  SavedScheduleSection,
} from './saved-schedules.js';
```

## Notas de contrato

- `offeringIds` identifica las secciones a guardar; el orden no importa (el backend
  lo ordena para comparar duplicados).
- `isActive` es `false` cuando la oferta quedó desactivada por un refresco del
  catálogo; el frontend lo muestra con una advertencia (FR-007).
- `createdAt` es ISO 8601.
- Los errores (`400`, `401`, `404`, `409`) usan el cuerpo estándar de Nest; no se
  agrega un tipo de error compartido.
- El contrato de autenticación (cookie/Bearer) es el de US-02 y no cambia.
