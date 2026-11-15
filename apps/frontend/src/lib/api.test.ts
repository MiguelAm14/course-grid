import { describe, expect, it } from 'vitest';
import { API_URL, buildLoginUrl } from './api';

describe('api', () => {
  it('points at the local API by default', () => {
    expect(API_URL).toBe('http://localhost:3000/api');
  });

  it('builds the Google login URL', () => {
    expect(buildLoginUrl()).toBe('http://localhost:3000/api/auth/google');
  });
});
