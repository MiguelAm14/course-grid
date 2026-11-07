const HOUR_MS = 3_600_000;

/** A cache without a successful run is always stale. */
export function isCacheStale(
  lastSuccessAt: Date | null,
  ttlHours: number,
  now: Date = new Date(),
): boolean {
  if (!lastSuccessAt) {
    return true;
  }
  return now.getTime() - lastSuccessAt.getTime() >= ttlHours * HOUR_MS;
}

/** Moment at which the cached snapshot stops being valid. */
export function nextRefreshAt(
  lastSuccessAt: Date | null,
  ttlHours: number,
): Date | null {
  if (!lastSuccessAt) {
    return null;
  }
  return new Date(lastSuccessAt.getTime() + ttlHours * HOUR_MS);
}
