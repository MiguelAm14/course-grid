/** Options for {@link withRetry}. All of them are optional. */
export interface RetryOptions {
  /** Total attempts, including the first one. Minimum 1. */
  attempts?: number;
  /** Delay before the second attempt, in milliseconds. */
  baseDelayMs?: number;
  /** Maximum delay between attempts, in milliseconds. */
  maxDelayMs?: number;
  /** Decides whether an error is worth retrying. */
  shouldRetry?: (error: unknown) => boolean;
  /** Called before sleeping between attempts. */
  onRetry?: (info: {
    error: unknown;
    attempt: number;
    delayMs: number;
  }) => void;
  /** Injectable sleep, useful for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable random source for the jitter, useful for tests. */
  random?: () => number;
}

const DEFAULT_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 300;
const DEFAULT_MAX_DELAY_MS = 900;

const RETRYABLE_CODES = new Set([
  'ECONNABORTED',
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED',
  'EAI_AGAIN',
  'ENOTFOUND',
  'EPIPE',
]);

/**
 * Returns `true` for timeout, network, 429 and 5xx errors. Client errors such as
 * 400 or 404 are permanent and must not be retried.
 */
export function isRetryableHttpError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as {
    isAxiosError?: boolean;
    code?: string;
    response?: { status?: number };
  };

  const status = candidate.response?.status;
  if (typeof status === 'number') {
    return status === 429 || status >= 500;
  }

  if (candidate.isAxiosError === true) {
    return true;
  }

  return candidate.code !== undefined && RETRYABLE_CODES.has(candidate.code);
}

/**
 * Runs `operation` and retries transient failures with exponential backoff plus
 * jitter. Non-retryable errors and the last attempt are rethrown untouched.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? DEFAULT_ATTEMPTS);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS);
  const maxDelayMs = Math.max(
    baseDelayMs,
    options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS,
  );
  const shouldRetry = options.shouldRetry ?? isRetryableHttpError;
  const sleep =
    options.sleep ??
    ((ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }));
  const random = options.random ?? Math.random;

  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (attempt === attempts || !shouldRetry(error)) {
        throw error;
      }

      const exponential = Math.min(
        maxDelayMs,
        baseDelayMs * 2 ** (attempt - 1),
      );
      const delayMs = Math.round(exponential * (0.5 + random() * 0.5));

      options.onRetry?.({ error, attempt, delayMs });
      await sleep(delayMs);
    }
  }

  // Unreachable: the loop either returns or throws.
  throw lastError;
}
