# Shared Type Contracts

**Feature**: `001-scraper-horarios-cache` | **Date**: 2026-11-06

Tipos que se agregan a `packages/shared/src/catalog.ts` y se re-exportan desde
`packages/shared/src/index.ts`. Backend y frontend consumen los mismos contratos
(Principio I de la constitución).

```ts
import type { CourseSession } from './scraper.js';

/** Estado de una corrida de scraping. */
export type ScrapeStatus = 'RUNNING' | 'SUCCESS' | 'FAILED';

/** Origen de una corrida de scraping. */
export type ScrapeTrigger = 'MANUAL' | 'SCHEDULED';

/** Códigos estables de error de scraping. */
export type ScrapeErrorCode =
  | 'PORTAL_UNAVAILABLE'
  | 'EMPTY_RESULT'
  | 'PARSE_FAILED'
  | 'PERSISTENCE_FAILED'
  | 'ALREADY_RUNNING'
  | 'STALE_RUN_RECOVERED'
  | 'INTERNAL_ERROR';

/** Conteos de una corrida. */
export interface ScrapeRunCounts {
  offeringsFound: number;
  offeringsNew: number;
  offeringsUpdated: number;
  offeringsDeactivated: number;
}

/** Resultado de una corrida de scraping. */
export interface ScrapeRunSummary {
  runId: string;
  plan: string;
  status: ScrapeStatus;
  triggeredBy: ScrapeTrigger;
  startedAt: string;
  finishedAt: string | null;
  counts: ScrapeRunCounts;
  /** true cuando se devolvió la corrida vigente sin volver a scrapear. */
  cached: boolean;
  errorCode: ScrapeErrorCode | null;
  errorMessage: string | null;
}

/** Estado de la caché de un plan. */
export interface ScrapeStatusResponse {
  plan: string;
  lastSuccessAt: string | null;
  isStale: boolean;
  nextRefreshAt: string | null;
  cacheTtlHours: number;
  lastRun: ScrapeRunSummary | null;
}

/** Resumen de un plan para la vista de catálogo. */
export interface CatalogPlanSummary {
  code: string;
  name: string | null;
  subjects: number;
  activeOfferings: number;
  lastSuccessAt: string | null;
}

/** Oferta activa expuesta por la API de catálogo. */
export interface CatalogOffering {
  id: string;
  clave: string;
  materia: string;
  creditos: number | null;
  profesor: string;
  seccion: string;
  horarios: CourseSession[];
}

/** Respuesta de `GET /api/catalog/offerings`. */
export interface CatalogOfferingsResponse {
  plan: string;
  generatedAt: string;
  offerings: CatalogOffering[];
}
```

## Notas de contrato

- `CatalogOffering.horarios` reutiliza `CourseSession` (`dia`, `horaInicio`,
  `horaFin`, `salon`), por lo que el formato de horas sigue siendo `HH:MM` y los
  días siguen en español.
- `ScrapeRunSummary.errorCode` es `null` en corridas exitosas y en la respuesta
  cacheada.
- El código de error se persiste como prefijo de `ScrapeRun.errorMessage`
  (`CODIGO: mensaje`) y se parsea al exponer el estado; el esquema no tiene una
  columna dedicada.
- No se exponen IDs internos de `Subject`, `Professor` ni `ScrapeRun` más allá de
  `runId` y el `id` de la oferta (necesario para guardar horarios en US-06).
- Los endpoints de escritura/estado no se consumen desde el frontend en este MVP;
  los tipos existen para tooling y futuras pantallas de administración.

## Cambios en `packages/shared/src/index.ts`

```ts
export type {
  CatalogOffering,
  CatalogOfferingsResponse,
  CatalogPlanSummary,
  ScrapeErrorCode,
  ScrapeRunCounts,
  ScrapeRunSummary,
  ScrapeStatus,
  ScrapeStatusResponse,
  ScrapeTrigger,
} from './catalog.js';
```
