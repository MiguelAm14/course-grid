import { useState } from 'react';
import type { AccountPlanResponse, CatalogPlanSummary } from '@course-grid/shared';
import { useAuth } from '../auth/auth-context';
import { apiFetch } from '../lib/api';
import { useMediaQuery } from '../lib/use-narrow';
import { formatPlanName, shortPlanName } from '../lib/plan-names';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { PlanOptions } from './PlanOptions';
import { useToast } from './toast-context';
import './ChangePlanDialog.css';

interface ChangePlanDialogProps {
  plans: CatalogPlanSummary[];
  /** Code of the career the account has now. */
  currentCode: string;
  onClose: () => void;
}

/**
 * Switches the career of the account (spec 010, US3). Nothing is deleted: the
 * data of every career stays and comes back when the student returns to it.
 * A modal window from 640 px, a bottom sheet below.
 */
export function ChangePlanDialog({ plans, currentCode, onClose }: ChangePlanDialogProps) {
  const { setUserPlan } = useAuth();
  const { showToast } = useToast();
  const wide = useMediaQuery('(min-width: 640px)');
  const [picked, setPicked] = useState(currentCode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const target = plans.find((plan) => plan.code === picked);
  const shortName = target ? shortPlanName(target.name, target.code) : picked;
  const unchanged = picked === currentCode;

  async function savePlan(code: string): Promise<void> {
    const response = await apiFetch<AccountPlanResponse>('/account/plan', {
      method: 'PUT',
      body: JSON.stringify({ plan: code }),
    });
    setUserPlan(response.plan);
  }

  async function confirm() {
    if (unchanged || saving) {
      return;
    }

    setSaving(true);
    setError(false);

    try {
      await savePlan(picked);
    } catch {
      setError(true);
      setSaving(false);
      return;
    }

    onClose();
    showToast({
      message: `Ahora ves ${formatPlanName(target?.name ?? null, picked)}.`,
      undo: () => savePlan(currentCode),
    });
  }

  return (
    <BottomSheet
      labelledBy="change-plan-title"
      onClose={onClose}
      modal={wide}
      footer={
        <>
          {wide && (
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
          )}
          <Button
            variant="primary"
            disabled={unchanged || saving}
            onClick={() => void confirm()}
          >
            Cambiar a {shortName}
          </Button>
        </>
      }
    >
      <div className="cg-change-plan__head">
        <h2 id="change-plan-title">Cambiar carrera</h2>
        <button
          type="button"
          className="cg-change-plan__close"
          aria-label="Cerrar"
          onClick={onClose}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <path
              d="M5 5l10 10M15 5L5 15"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      <p className="cg-change-plan__note">
        Tus datos de cada carrera se guardan. Si regresas, los encuentras como
        los dejaste.
      </p>
      <PlanOptions
        label="Carreras"
        plans={plans}
        value={picked}
        currentCode={currentCode}
        onChange={setPicked}
      />
      {error && (
        <p role="alert" className="cg-change-plan__error">
          No pudimos cambiar tu carrera. Inténtalo de nuevo.
        </p>
      )}
    </BottomSheet>
  );
}
