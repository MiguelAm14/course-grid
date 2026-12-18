import { describe, expect, it } from 'vitest';
import { runLimited } from './run-limited';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('runLimited', () => {
  it('never runs more tasks at once than the limit', async () => {
    let running = 0;
    let peak = 0;

    const { ok } = await runLimited(
      Array.from({ length: 10 }, (_, index) => index),
      async (item) => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running -= 1;
        return item;
      },
      3,
    );

    expect(peak).toBe(3);
    expect(ok).toHaveLength(10);
  });

  it('uses a limit of 4 by default', async () => {
    let running = 0;
    let peak = 0;

    await runLimited(Array.from({ length: 12 }, (_, index) => index), async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
    });

    expect(peak).toBe(4);
  });

  it('keeps the order of the results even when tasks finish out of order', async () => {
    const first = deferred();
    const { ok } = await runLimited(
      ['a', 'b', 'c'],
      async (item) => {
        if (item === 'a') {
          await first.promise;
        } else if (item === 'c') {
          first.resolve();
        }
        return item.toUpperCase();
      },
      3,
    );

    expect(ok).toEqual(['A', 'B', 'C']);
  });

  it('reports the items that failed and keeps the rest', async () => {
    const boom = new Error('boom');
    const { ok, failed } = await runLimited(
      [1, 2, 3, 4],
      async (item) => {
        if (item % 2 === 0) {
          throw boom;
        }
        return item * 10;
      },
      2,
    );

    expect(ok).toEqual([10, 30]);
    expect(failed).toEqual([
      { item: 2, error: boom },
      { item: 4, error: boom },
    ]);
  });

  it('handles an empty list', async () => {
    expect(await runLimited([], async () => 1)).toEqual({ ok: [], failed: [] });
  });
});
