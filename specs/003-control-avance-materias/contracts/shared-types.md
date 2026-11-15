# Shared Type Contracts

**Feature**: `003-control-avance-materias` | **Date**: 2026-11-15

Tipos que se agregan a `packages/shared/src/progress.ts` y se re-exportan desde
`packages/shared/src/index.ts` (Principio I).

```ts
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
```

## Cambios en `packages/shared/src/index.ts`

```ts
export type {
  ApprovalResponse,
  ProgressResponse,
  ProgressSubject,
  UpdateApprovalRequest,
} from './progress.js';
```

## Notas de contrato

- `subjectId` es el `id` interno de `Subject`; es estable y no cambia entre
  refrescos del catálogo (el scraper hace upsert por `(planId, code)`).
- `creditos` es `null` cuando el catálogo no lo expone (igual que en `CatalogOffering`).
- `approved` es la única señal que el frontend usa para distinguir estados
  (FR-005); no hay estado "en curso".
- El error de autorización (`401`) y el `404` de materia inexistente usan el
  cuerpo estándar de Nest; no se agrega un tipo de error compartido.
- El contrato de autenticación (cookie/Bearer) es el de US-02 y no cambia.
