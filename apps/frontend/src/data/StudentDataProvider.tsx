import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { ReactNode } from 'react';
import type {
  CatalogPlanSummary,
  PreferencesResponse,
  ProgressResponse,
  ProgressSubject,
  SavedScheduleResponse,
} from '@course-grid/shared';
import { apiFetch } from '../lib/api';
import { StudentDataContext } from './student-data-context';
import type { StudentDataValue, StudentResource } from './student-data-context';

interface State {
  /** The career of the account, from the catalog (null while it loads). */
  plan: CatalogPlanSummary | null;
  /** Every known career, in the order the API sends them. */
  plans: CatalogPlanSummary[];
  progress: ProgressSubject[] | null;
  preferences: PreferencesResponse | null;
  saved: SavedScheduleResponse[] | null;
  loading: Record<StudentResource, boolean>;
  errors: Partial<Record<StudentResource, string>>;
}

type Data = Pick<State, 'plan' | 'plans' | 'progress' | 'preferences' | 'saved'>;

type Action =
  | { type: 'start'; resource: StudentResource }
  | { type: 'done'; resource: StudentResource; data: Partial<Data> }
  | { type: 'fail'; resource: StudentResource }
  | { type: 'update'; data: (state: State) => Partial<Data> };

const ERRORS: Record<StudentResource, string> = {
  plan: 'No pudimos cargar tu plan de estudios. Recarga la página para intentarlo de nuevo.',
  progress: 'No pudimos cargar tu avance. Recarga la página para intentarlo de nuevo.',
  preferences:
    'No pudimos cargar tus materias. Recarga la página para intentarlo de nuevo.',
  saved:
    'No pudimos cargar tus horarios guardados. Recarga la página para intentarlo de nuevo.',
};

const initialState: State = {
  plan: null,
  plans: [],
  progress: null,
  preferences: null,
  saved: null,
  loading: { plan: true, progress: true, preferences: true, saved: true },
  errors: {},
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'start':
      return {
        ...state,
        loading: { ...state.loading, [action.resource]: true },
        errors: { ...state.errors, [action.resource]: undefined },
      };
    case 'done':
      return {
        ...state,
        ...action.data,
        loading: { ...state.loading, [action.resource]: false },
      };
    case 'fail':
      return {
        ...state,
        loading: { ...state.loading, [action.resource]: false },
        errors: { ...state.errors, [action.resource]: ERRORS[action.resource] },
      };
    case 'update':
      return { ...state, ...action.data(state) };
  }
}

/**
 * Loads once the data that several tabs share (research R5): default plan,
 * progress, preferences and saved schedules. Pages update it optimistically.
 * It holds no business rules.
 */
export function StudentDataProvider({
  plan: accountPlan,
  children,
}: {
  /** Code of the career of the account; remount the provider when it changes. */
  plan: string;
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const planCode = useRef<string | null>(accountPlan);
  const mounted = useRef(true);

  const load = useCallback(async (resource: StudentResource) => {
    dispatch({ type: 'start', resource });

    try {
      if (resource === 'plan' || resource === 'progress') {
        if (resource === 'plan' || planCode.current === null) {
          dispatch({ type: 'start', resource: 'progress' });
          const plans = await apiFetch<CatalogPlanSummary[]>('/catalog/plans');
          const plan = plans.find((item) => item.code === planCode.current) ?? null;

          if (mounted.current) {
            dispatch({ type: 'done', resource: 'plan', data: { plan, plans } });
          }
        }

        if (planCode.current === null) {
          if (mounted.current) {
            dispatch({ type: 'done', resource: 'progress', data: { progress: [] } });
          }
          return;
        }

        try {
          const response = await apiFetch<ProgressResponse>(
            '/progress/subjects',
          );

          if (mounted.current) {
            dispatch({
              type: 'done',
              resource: 'progress',
              data: { progress: response.subjects },
            });
          }
        } catch {
          if (mounted.current) {
            dispatch({ type: 'fail', resource: 'progress' });
          }
        }
        return;
      }

      if (resource === 'preferences') {
        const preferences = await apiFetch<PreferencesResponse>('/preferences');

        if (mounted.current) {
          dispatch({ type: 'done', resource, data: { preferences } });
        }
        return;
      }

      const saved = await apiFetch<SavedScheduleResponse[]>('/saved-schedules');

      if (mounted.current) {
        dispatch({ type: 'done', resource, data: { saved } });
      }
    } catch {
      if (mounted.current) {
        dispatch({ type: 'fail', resource });

        if (resource === 'plan') {
          dispatch({ type: 'fail', resource: 'progress' });
        }
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load('plan');
    void load('preferences');
    void load('saved');

    return () => {
      mounted.current = false;
    };
  }, [load]);

  const setProgress = useCallback(
    (update: (current: ProgressSubject[]) => ProgressSubject[]) =>
      dispatch({
        type: 'update',
        data: (current) => ({ progress: update(current.progress ?? []) }),
      }),
    [],
  );

  const setPreferences = useCallback(
    (update: (current: PreferencesResponse) => PreferencesResponse) =>
      dispatch({
        type: 'update',
        data: (current) =>
          current.preferences ? { preferences: update(current.preferences) } : {},
      }),
    [],
  );

  const setSaved = useCallback(
    (update: (current: SavedScheduleResponse[]) => SavedScheduleResponse[]) =>
      dispatch({
        type: 'update',
        data: (current) => ({ saved: update(current.saved ?? []) }),
      }),
    [],
  );

  const value = useMemo<StudentDataValue>(
    () => ({
      ...state,
      approvedCount: state.progress?.filter((subject) => subject.approved).length ?? 0,
      selectedCount: state.preferences?.selectedSubjects.length ?? 0,
      savedCount: state.saved?.length ?? 0,
      hasInactiveSaved:
        state.saved?.some((schedule) =>
          schedule.sections.some((section) => !section.isActive),
        ) ?? false,
      refresh: load,
      setProgress,
      setPreferences,
      setSaved,
    }),
    [state, load, setProgress, setPreferences, setSaved],
  );

  return (
    <StudentDataContext.Provider value={value}>{children}</StudentDataContext.Provider>
  );
}
