import type { CatalogPlanSummary } from '@course-grid/shared';
import { formatPlanName } from '../lib/plan-names';
import './PlanOptions.css';

interface PlanOptionsProps {
  plans: CatalogPlanSummary[];
  /** Code of the picked career, or null while nothing is picked. */
  value: string | null;
  onChange: (code: string) => void;
  /** The career the account has now; it gets the «Actual» badge. */
  currentCode?: string | null;
  /** Names the radio group for assistive technology. */
  label: string;
}

function detail(plan: CatalogPlanSummary): string {
  if (plan.activeOfferings === 0) {
    return `Clave ${plan.code} · Sin grupos aún`;
  }

  return `Clave ${plan.code} · ${plan.activeOfferings} ${
    plan.activeOfferings === 1 ? 'grupo' : 'grupos'
  }`;
}

/**
 * The careers as radio options, in the order the API sends them: two columns on
 * wide screens, one on a phone. Shared by the first pick and the change dialog.
 */
export function PlanOptions({
  plans,
  value,
  onChange,
  currentCode = null,
  label,
}: PlanOptionsProps) {
  return (
    <div role="radiogroup" aria-label={label} className="cg-plan-options">
      {plans.map((plan) => (
        <label
          key={plan.code}
          className={`cg-plan-option${value === plan.code ? ' is-picked' : ''}`}
        >
          <input
            type="radio"
            name="plan"
            value={plan.code}
            checked={value === plan.code}
            onChange={() => onChange(plan.code)}
          />
          <span className="cg-plan-option__dot" aria-hidden="true" />
          <span className="cg-plan-option__text">
            <strong>{formatPlanName(plan.name, plan.code)}</strong>
            <span>{detail(plan)}</span>
          </span>
          {plan.code === currentCode && (
            <span className="cg-plan-option__badge">Actual</span>
          )}
        </label>
      ))}
    </div>
  );
}
