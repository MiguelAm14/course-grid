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
