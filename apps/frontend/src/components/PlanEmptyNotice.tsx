import type { CatalogPlanSummary } from '@course-grid/shared';
import { formatPlanName } from '../lib/plan-names';
import './PlanEmptyNotice.css';

/**
 * Tells the student that their career has no groups loaded yet (spec 010,
 * FR-015). Informative, not an error: grey, with an info icon.
 */
export function PlanEmptyNotice({ plan }: { plan: CatalogPlanSummary }) {
  return (
    <p role="status" className="cg-plan-empty">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M10 9v5M10 6v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      Aún no hay grupos cargados para {formatPlanName(plan.name, plan.code)}.
    </p>
  );
}
