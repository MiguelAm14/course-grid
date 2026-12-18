const VIEWED_KEY = 'cg-schedules-viewed';

/** Remembers on this device that the student has seen schedule combinations. */
export function markSchedulesViewed(): void {
  try {
    window.localStorage.setItem(VIEWED_KEY, '1');
  } catch {
    // Without storage the step simply stays incomplete.
  }
}

export function hasViewedSchedules(): boolean {
  try {
    return window.localStorage.getItem(VIEWED_KEY) === '1';
  } catch {
    return false;
  }
}

export type FlowStepId = 'progress' | 'subjects' | 'schedules' | 'saved';
export type FlowStepState = 'done' | 'current' | 'pending';

export interface FlowStep {
  id: FlowStepId;
  complete: boolean;
  state: FlowStepState;
}

export interface FlowInput {
  approvedCount: number;
  selectedCount: number;
  savedCount: number;
  schedulesViewed: boolean;
}

/**
 * The four steps of the flow with their state: the first incomplete one is the
 * current step, the ones before it are done and the ones after it pending.
 * Presentation only: it decides what to suggest next, not what is allowed.
 */
export function computeFlowSteps(input: FlowInput): {
  steps: FlowStep[];
  allDone: boolean;
} {
  const complete: Record<FlowStepId, boolean> = {
    progress: input.approvedCount > 0,
    subjects: input.selectedCount > 0,
    schedules: input.schedulesViewed || input.savedCount > 0,
    saved: input.savedCount > 0,
  };
  const ids: FlowStepId[] = ['progress', 'subjects', 'schedules', 'saved'];
  const currentIndex = ids.findIndex((id) => !complete[id]);

  return {
    steps: ids.map((id, index) => ({
      id,
      complete: complete[id],
      state:
        currentIndex === -1 || index < currentIndex
          ? 'done'
          : index === currentIndex
            ? 'current'
            : 'pending',
    })),
    allDone: currentIndex === -1,
  };
}
