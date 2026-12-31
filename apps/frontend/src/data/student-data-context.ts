import { createContext, useContext } from 'react';
import type {
  CatalogPlanSummary,
  PreferencesResponse,
  ProgressSubject,
  SavedScheduleResponse,
} from '@course-grid/shared';

export type StudentResource = 'plan' | 'progress' | 'preferences' | 'saved';

type Updater<T> = (current: T) => T;

export interface StudentDataValue {
  /** The career of the account. */
  plan: CatalogPlanSummary | null;
  /** Every known career, in the order the API sends them. */
  plans: CatalogPlanSummary[];
  progress: ProgressSubject[] | null;
  preferences: PreferencesResponse | null;
  saved: SavedScheduleResponse[] | null;
  loading: Record<StudentResource, boolean>;
  errors: Partial<Record<StudentResource, string>>;

  approvedCount: number;
  selectedCount: number;
  savedCount: number;
  hasInactiveSaved: boolean;

  refresh: (resource: StudentResource) => Promise<void>;
  setProgress: (update: Updater<ProgressSubject[]>) => void;
  setPreferences: (update: Updater<PreferencesResponse>) => void;
  setSaved: (update: Updater<SavedScheduleResponse[]>) => void;
}

export const StudentDataContext = createContext<StudentDataValue | undefined>(
  undefined,
);

/** Student data shared by the tabs. Must be used inside `StudentDataProvider`. */
export function useStudentData(): StudentDataValue {
  const value = useContext(StudentDataContext);

  if (!value) {
    throw new Error('useStudentData must be used within a StudentDataProvider.');
  }

  return value;
}
