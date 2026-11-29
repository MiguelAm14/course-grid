# Shared Type Contracts

**Feature**: `005-algoritmo-sin-empalmes` | **Date**: 2026-11-29

Tipos que se agregan a `packages/shared/src/schedules.ts` y se re-exportan desde
`packages/shared/src/index.ts` (Principio I). Reutiliza `CourseSession` de
`scraper.ts`.

```ts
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
```

## Cambios en `packages/shared/src/index.ts`

```ts
export type {
  GenerateSchedulesRequest,
  ScheduleCombination,
  ScheduleGenerationResponse,
  ScheduleSection,
} from './schedules.js';
```

## Notas de contrato

- `horarios` reutiliza `CourseSession` (`dia`, `horaInicio`, `horaFin`, `salon`)
  de `scraper.ts`; el backend convierte `weekday`/`startMin`/`endMin` a ese formato.
- `id` de una combinación es determinista: `offeringId` de sus secciones unidos
  por `|`, en orden de materia.
- `total` es el número completo de combinaciones válidas; `returned` es
  `min(limit, total)` y `truncated` es `total > limit`.
- `emptyReason` es `null` cuando hay resultados; si no, describe la causa en
  lenguaje claro.
- Los errores (`401`, `400`) usan el cuerpo estándar de Nest; no se agrega un
  tipo de error compartido.
- El contrato de autenticación (cookie/Bearer) es el de US-02 y no cambia.
