import { useEffect, useState } from 'react';
import type { AccountPlanResponse, CatalogPlanSummary } from '@course-grid/shared';
import { useAuth } from '../auth/auth-context';
import { Button } from '../components/Button';
import { LoadingLine } from '../components/LoadingLine';
import { PlanOptions } from '../components/PlanOptions';
import { apiFetch } from '../lib/api';
import { formatPlanName } from '../lib/plan-names';
import './ChoosePlanPage.css';

/**
 * First thing a student without a career sees (spec 010, US1): the careers as
 * options and «Continuar», disabled until one is picked (FR-012).
 */
export function ChoosePlanPage() {
  const { setUserPlan } = useAuth();
  const [plans, setPlans] = useState<CatalogPlanSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    let active = true;

    apiFetch<CatalogPlanSummary[]>('/catalog/plans')
      .then((response) => active && setPlans(response))
      .catch(() => active && setLoadError(true));

    return () => {
      active = false;
    };
  }, []);

  const pickedPlan = plans?.find((plan) => plan.code === picked) ?? null;

  async function confirm() {
    if (!picked || saving) {
      return;
    }

    setSaving(true);
    setSaveError(false);

    try {
      const response = await apiFetch<AccountPlanResponse>('/account/plan', {
        method: 'PUT',
        body: JSON.stringify({ plan: picked }),
      });
      setUserPlan(response.plan);
    } catch {
      setSaveError(true);
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="choose-plan-title" className="cg-choose-plan">
      <h1 id="choose-plan-title">¿Qué carrera estudias?</h1>
      <p className="cg-choose-plan__lead">
        Así te mostramos solo tus materias y grupos. Puedes cambiarla después
        desde tu cuenta.
      </p>

      {loadError ? (
        <p role="alert" className="cg-choose-plan__error">
          No pudimos cargar las carreras. Recarga la página para intentarlo de
          nuevo.
        </p>
      ) : plans === null ? (
        <LoadingLine label="Cargando carreras…" />
      ) : plans.length === 0 ? (
        <p role="status" className="cg-choose-plan__empty">
          La oferta de las carreras aún no se ha cargado. Vuelve a intentarlo
          en unos minutos.
        </p>
      ) : (
        <>
          <PlanOptions
            label="Carreras"
            plans={plans}
            value={picked}
            onChange={setPicked}
          />

          <div className="cg-choose-plan__footer">
            <p aria-live="polite">
              {pickedPlan
                ? `Elegiste ${formatPlanName(pickedPlan.name, pickedPlan.code)}.`
                : 'Elige una carrera para continuar.'}
            </p>
            <Button
              variant="primary"
              disabled={!picked || saving}
              onClick={() => void confirm()}
            >
              Continuar
            </Button>
          </div>

          {saveError && (
            <p role="alert" className="cg-choose-plan__error">
              No pudimos guardar tu carrera. Inténtalo de nuevo.
            </p>
          )}
        </>
      )}
    </section>
  );
}
