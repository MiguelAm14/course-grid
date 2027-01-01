import { Injectable } from '@nestjs/common';

const WINDOW_MS = 60 * 60 * 1000;

/**
 * Sliding-window limit on guest creation per network address.
 *
 * Only timestamps are kept, in memory and per process: addresses are never
 * stored in the database or logged (spec 011, FR-020).
 */
@Injectable()
export class GuestLimiter {
  private readonly hits = new Map<string, number[]>();

  /** Registers a creation. Returns false when the address is over the limit. */
  tryAcquire(address: string, limit: number, now = Date.now()): boolean {
    this.prune(now);

    const recent = this.hits.get(address) ?? [];
    if (recent.length >= limit) {
      return false;
    }

    recent.push(now);
    this.hits.set(address, recent);
    return true;
  }

  private prune(now: number): void {
    for (const [address, times] of this.hits) {
      const recent = times.filter((time) => now - time < WINDOW_MS);
      if (recent.length === 0) {
        this.hits.delete(address);
      } else {
        this.hits.set(address, recent);
      }
    }
  }
}
