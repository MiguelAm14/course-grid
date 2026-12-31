import type { CourseSession } from './scraper.js';

/** Status of a scrape run. */
export type ScrapeStatus = 'RUNNING' | 'SUCCESS' | 'FAILED';

/** What triggered a scrape run. */
export type ScrapeTrigger = 'MANUAL' | 'SCHEDULED';

/** Stable error codes for scraping and cache operations. */
export type ScrapeErrorCode =
  | 'PORTAL_UNAVAILABLE'
  /** The portal answered 403, 429 or a traffic check page. Never retried. */
  | 'PORTAL_BLOCKED'
  | 'EMPTY_RESULT'
  | 'PARSE_FAILED'
  | 'PERSISTENCE_FAILED'
  | 'ALREADY_RUNNING'
  | 'STALE_RUN_RECOVERED'
  | 'INTERNAL_ERROR';

/** Counts produced by a scrape run. */
export interface ScrapeRunCounts {
  offeringsFound: number;
  offeringsNew: number;
  offeringsUpdated: number;
  offeringsDeactivated: number;
}

/** Result of a scrape run exposed by the API. */
export interface ScrapeRunSummary {
  runId: string;
  plan: string;
  status: ScrapeStatus;
  triggeredBy: ScrapeTrigger;
  startedAt: string;
  finishedAt: string | null;
  counts: ScrapeRunCounts;
  /** `true` when the cached run was returned without scraping. */
  cached: boolean;
  errorCode: ScrapeErrorCode | null;
  errorMessage: string | null;
}

/** Cache status of an academic plan. */
export interface ScrapeStatusResponse {
  plan: string;
  lastSuccessAt: string | null;
  isStale: boolean;
  nextRefreshAt: string | null;
  cacheTtlHours: number;
  lastRun: ScrapeRunSummary | null;
}

/** Summary of an academic plan for the catalog view. */
export interface CatalogPlanSummary {
  code: string;
  name: string | null;
  subjects: number;
  activeOfferings: number;
  lastSuccessAt: string | null;
}

/** Active offering exposed by the catalog API. */
export interface CatalogOffering {
  id: string;
  clave: string;
  materia: string;
  creditos: number | null;
  profesor: string;
  seccion: string;
  horarios: CourseSession[];
}

/** Response of `GET /api/catalog/offerings`. */
export interface CatalogOfferingsResponse {
  plan: string;
  generatedAt: string;
  offerings: CatalogOffering[];
}
