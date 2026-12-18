import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeFlowSteps, hasViewedSchedules, markSchedulesViewed } from './flow-steps';

const empty = { approvedCount: 0, selectedCount: 0, savedCount: 0, schedulesViewed: false };

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('computeFlowSteps', () => {
  it('keeps the fixed order of the four steps', () => {
    expect(computeFlowSteps(empty).steps.map((step) => step.id)).toEqual([
      'progress',
      'subjects',
      'schedules',
      'saved',
    ]);
  });

  it('makes the first step current for a student with no data', () => {
    const { steps, allDone } = computeFlowSteps(empty);

    expect(steps.map((step) => step.state)).toEqual(['current', 'pending', 'pending', 'pending']);
    expect(allDone).toBe(false);
  });

  it('marks earlier steps done and later ones pending', () => {
    const { steps } = computeFlowSteps({ ...empty, approvedCount: 3, selectedCount: 2 });

    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'current', 'pending']);
  });

  it('counts the schedules step as complete once combinations were viewed', () => {
    const { steps } = computeFlowSteps({
      ...empty,
      approvedCount: 1,
      selectedCount: 1,
      schedulesViewed: true,
    });

    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'done', 'current']);
  });

  it('counts the schedules step as complete when there is a saved schedule', () => {
    const { steps } = computeFlowSteps({
      ...empty,
      approvedCount: 1,
      selectedCount: 1,
      savedCount: 1,
    });

    expect(steps.find((step) => step.id === 'schedules')?.complete).toBe(true);
  });

  it('reports allDone when every step is complete', () => {
    const { steps, allDone } = computeFlowSteps({
      approvedCount: 2,
      selectedCount: 3,
      savedCount: 1,
      schedulesViewed: false,
    });

    expect(allDone).toBe(true);
    expect(steps.every((step) => step.state === 'done')).toBe(true);
  });

  it('follows the first incomplete step even if a later one is complete', () => {
    const { steps } = computeFlowSteps({ ...empty, savedCount: 1 });

    expect(steps.map((step) => [step.complete, step.state])).toEqual([
      [false, 'current'],
      [false, 'pending'],
      [true, 'pending'],
      [true, 'pending'],
    ]);
  });
});

describe('schedules viewed flag', () => {
  it('is remembered on this device', () => {
    expect(hasViewedSchedules()).toBe(false);

    markSchedulesViewed();

    expect(window.localStorage.getItem('cg-schedules-viewed')).toBe('1');
    expect(hasViewedSchedules()).toBe(true);
  });

  it('survives a storage that throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => markSchedulesViewed()).not.toThrow();
    expect(hasViewedSchedules()).toBe(false);
  });
});
