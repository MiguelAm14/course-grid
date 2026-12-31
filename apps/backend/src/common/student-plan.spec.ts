import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { requirePlan } from './student-plan.js';

describe('requirePlan', () => {
  it('returns the code of the career of the account', () => {
    expect(requirePlan({ plan: 'a' })).toBe('a');
  });

  it('asks for a career first when the account has none', () => {
    expect(() => requirePlan({ plan: null })).toThrow(ConflictException);
    expect(() => requirePlan({ plan: null })).toThrow(
      'Elige tu carrera primero.',
    );
  });
});
