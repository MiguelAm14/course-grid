import { useEffect, useState } from 'react';
import type {
  ApprovalResponse,
  CatalogPlanSummary,
  ProgressResponse,
  ProgressSubject,
} from '@course-grid/shared';
import { apiFetch } from '../lib/api';
import { pickDefaultPlan } from '../lib/plans';

/** Visual progress of the student over the first academic plan. */
export function ProgressPage() {
  const [plan, setPlan] = useState<CatalogPlanSummary | null>(null);
  const [subjects, setSubjects] = useState<ProgressSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const plans = await apiFetch<CatalogPlanSummary[]>('/catalog/plans');
        if (!active) {
          return;
        }

        const firstPlan = pickDefaultPlan(plans);
        if (!firstPlan) {
          setPlan(null);
          return;
        }

        setPlan(firstPlan);
        const progress = await apiFetch<ProgressResponse>(
          `/progress/subjects?plan=${encodeURIComponent(firstPlan.code)}`,
        );
        if (active) {
          setSubjects(progress.subjects);
        }
      } catch {
        if (active) {
          setError('No pudimos cargar tu avance. Inténtalo de nuevo.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  async function toggle(subject: ProgressSubject): Promise<void> {
    const approved = !subject.approved;

    setError(null);
    setSavingId(subject.subjectId);
    setSubjects((current) =>
      current.map((item) =>
        item.subjectId === subject.subjectId ? { ...item, approved } : item,
      ),
    );

    try {
      const result = await apiFetch<ApprovalResponse>(
        `/progress/subjects/${subject.subjectId}/approval`,
        {
          method: 'PUT',
          body: JSON.stringify({ approved }),
        },
      );

      setSubjects((current) =>
        current.map((item) =>
          item.subjectId === result.subjectId
            ? { ...item, approved: result.approved }
            : item,
        ),
      );
    } catch {
      setSubjects((current) =>
        current.map((item) =>
          item.subjectId === subject.subjectId
            ? { ...item, approved: subject.approved }
            : item,
        ),
      );
      setError('No pudimos guardar el cambio. Inténtalo de nuevo.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <main className="progress">
      <h1>Mi avance</h1>

      {plan && <p className="plan-name">{plan.name ?? plan.code}</p>}

      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}

      {loading ? (
        <p className="loading">Cargando…</p>
      ) : !plan ? (
        <p>No hay planes disponibles.</p>
      ) : subjects.length === 0 ? (
        <p className="empty-state">Este plan no tiene materias registradas.</p>
      ) : (
        <ul className="progress-list">
          {subjects.map((subject) => (
            <li
              key={subject.subjectId}
              className={`progress-subject ${
                subject.approved ? 'approved' : 'pending'
              }`}
            >
              <label>
                <input
                  type="checkbox"
                  aria-label={subject.materia}
                  checked={subject.approved}
                  disabled={savingId === subject.subjectId}
                  onChange={() => void toggle(subject)}
                />
                <span className="subject-clave">{subject.clave}</span>
                <span className="subject-materia">{subject.materia}</span>
                {subject.creditos !== null && (
                  <span className="subject-creditos">
                    {subject.creditos} créditos
                  </span>
                )}
                <span
                  className={`subject-status ${
                    subject.approved ? 'approved' : 'pending'
                  }`}
                >
                  {subject.approved ? 'Aprobada' : 'Pendiente'}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
