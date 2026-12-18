export interface LimitedResult<T, I> {
  /** Results of the tasks that succeeded, in the order of the items. */
  ok: T[];
  failed: { item: I; error: unknown }[];
}

/**
 * Runs `worker` over `items` with at most `limit` tasks in flight, so a batch
 * of requests does not flood the API (research R9). One failure does not stop
 * the rest.
 */
export async function runLimited<I, T>(
  items: I[],
  worker: (item: I) => Promise<T>,
  limit = 4,
): Promise<LimitedResult<T, I>> {
  const outcomes: Array<{ value: T } | { error: unknown }> = new Array(items.length);
  let next = 0;

  async function lane(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;

      try {
        outcomes[index] = { value: await worker(items[index]) };
      } catch (error) {
        outcomes[index] = { error };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => lane()),
  );

  const result: LimitedResult<T, I> = { ok: [], failed: [] };

  outcomes.forEach((outcome, index) => {
    if ('value' in outcome) {
      result.ok.push(outcome.value);
    } else {
      result.failed.push({ item: items[index], error: outcome.error });
    }
  });

  return result;
}
