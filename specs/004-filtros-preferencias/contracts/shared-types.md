# Shared Type Contracts

**Feature**: `004-filtros-preferencias` | **Date**: 2026-11-16

Tipos que se agregan a `packages/shared/src/preferences.ts` y se re-exportan desde
`packages/shared/src/index.ts` (Principio I). Reutiliza `Shift` de `auth.ts`.

```ts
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

/** Respuesta de `GET /api/preferences` (también la consume US-05). */
export interface PreferencesResponse {
  selectedSubjects: SelectedSubject[];
  exclusions: SubjectExclusions[];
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
```

## Cambios en `packages/shared/src/index.ts`

```ts
export type {
  ExclusionResponse,
  PreferencesResponse,
  ProfessorRef,
  SelectedSubject,
  SelectionResponse,
  ShiftPayload,
  SubjectExclusions,
  SubjectSearchResponse,
  SubjectSearchResult,
} from './preferences.js';
```

## Notas de contrato

- `subjectId` es el `id` interno de `Subject`; `professorId` el de `Professor`;
  ambos son estables entre refrescos del catálogo.
- `creditos` es `null` cuando el catálogo no lo expone (igual que en `CatalogOffering`).
- `shift` reutiliza el tipo `Shift` (`MORNING`/`AFTERNOON`/`ANY`) de `auth.ts`.
- `query` devuelve el texto de búsqueda normalizado (sin espacios en los extremos).
- Los errores (`401`, `404`, `400`) usan el cuerpo estándar de Nest; no se agrega
  un tipo de error compartido.
- El contrato de autenticación (cookie/Bearer) es el de US-02 y no cambia.
