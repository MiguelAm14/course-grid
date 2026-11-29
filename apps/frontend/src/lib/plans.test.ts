import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAN_CODE, pickDefaultPlan } from './plans';

function plan(code: string) {
  return {
    code,
    name: null,
    subjects: 1,
    activeOfferings: 1,
    lastSuccessAt: null,
  };
}

describe('pickDefaultPlan', () => {
  it('prefers the configured default plan code', () => {
    expect(pickDefaultPlan([plan('a'), plan(DEFAULT_PLAN_CODE)])?.code).toBe(
      DEFAULT_PLAN_CODE,
    );
  });

  it('falls back to the first plan when the default is absent', () => {
    expect(pickDefaultPlan([plan('a'), plan('b')])?.code).toBe('a');
  });

  it('returns null when there are no plans', () => {
    expect(pickDefaultPlan([])).toBeNull();
  });
});
