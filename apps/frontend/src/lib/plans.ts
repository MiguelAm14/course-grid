import type { CatalogPlanSummary } from '@course-grid/shared';

/** Plan code that must be selected by default when available. */
export const DEFAULT_PLAN_CODE = '1';

/** Picks the default plan, falling back to the first one in the catalog. */
export function pickDefaultPlan(
  plans: CatalogPlanSummary[],
): CatalogPlanSummary | null {
  return plans.find((plan) => plan.code === DEFAULT_PLAN_CODE) ?? plans[0] ?? null;
}
