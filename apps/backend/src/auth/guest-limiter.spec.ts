import { GuestLimiter } from './guest-limiter.js';

const HOUR = 60 * 60 * 1000;

describe('GuestLimiter', () => {
  it('allows the limit and refuses the next one', () => {
    const limiter = new GuestLimiter();
    for (let i = 0; i < 30; i++) {
      expect(limiter.tryAcquire('1.1.1.1', 30, 1000)).toBe(true);
    }
    expect(limiter.tryAcquire('1.1.1.1', 30, 1000)).toBe(false);
  });

  it('slides the window', () => {
    const limiter = new GuestLimiter();
    expect(limiter.tryAcquire('a', 1, 0)).toBe(true);
    expect(limiter.tryAcquire('a', 1, HOUR - 1)).toBe(false);
    expect(limiter.tryAcquire('a', 1, HOUR)).toBe(true);
  });

  it('counts each address on its own', () => {
    const limiter = new GuestLimiter();
    expect(limiter.tryAcquire('a', 1, 0)).toBe(true);
    expect(limiter.tryAcquire('b', 1, 0)).toBe(true);
    expect(limiter.tryAcquire('a', 1, 0)).toBe(false);
  });

  it('forgets addresses whose hits all expired', () => {
    const limiter = new GuestLimiter();
    limiter.tryAcquire('a', 5, 0);
    limiter.tryAcquire('b', 5, 2 * HOUR);
    const hits = (limiter as unknown as { hits: Map<string, number[]> }).hits;
    expect([...hits.keys()]).toEqual(['b']);
  });
});
