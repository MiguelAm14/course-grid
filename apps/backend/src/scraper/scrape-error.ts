import type { ScrapeErrorCode } from '@course-grid/shared';
import axios from 'axios';

const KNOWN_CODES: readonly ScrapeErrorCode[] = [
  'PORTAL_UNAVAILABLE',
  'EMPTY_RESULT',
  'PARSE_FAILED',
  'PERSISTENCE_FAILED',
  'ALREADY_RUNNING',
  'STALE_RUN_RECOVERED',
  'INTERNAL_ERROR',
];

const ERROR_PATTERN = /^([A-Z][A-Z_]*):\s*([\s\S]*)$/;

/** Error with a stable code that can be persisted and mapped to HTTP. */
export class ScrapeError extends Error {
  readonly code: ScrapeErrorCode;

  constructor(code: ScrapeErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'ScrapeError';
    this.code = code;
  }
}

/** Serializes a code and message into the `ScrapeRun.errorMessage` column. */
export function formatErrorMessage(
  code: ScrapeErrorCode,
  message: string,
): string {
  return `${code}: ${message}`;
}

/** Reads back a code/message pair stored with {@link formatErrorMessage}. */
export function parseErrorMessage(value: string | null): {
  code: ScrapeErrorCode | null;
  message: string | null;
} {
  if (!value) {
    return { code: null, message: null };
  }

  const match = ERROR_PATTERN.exec(value);
  if (!match) {
    return { code: null, message: value };
  }

  const code = match[1];
  return {
    code: isKnownCode(code) ? code : null,
    message: match[2],
  };
}

function isKnownCode(value: string): value is ScrapeErrorCode {
  return (KNOWN_CODES as readonly string[]).includes(value);
}

function isPrismaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' && name.startsWith('Prisma');
}

/** Classifies any error thrown during a scrape into a stable code. */
export function classifyScrapeError(error: unknown): {
  code: ScrapeErrorCode;
  message: string;
} {
  if (error instanceof ScrapeError) {
    return { code: error.code, message: error.message };
  }

  if (axios.isAxiosError(error)) {
    return {
      code: 'PORTAL_UNAVAILABLE',
      message: `El portal no respondió correctamente: ${error.message}`,
    };
  }

  if (isPrismaError(error)) {
    return {
      code: 'PERSISTENCE_FAILED',
      message:
        error instanceof Error
          ? `No se pudo guardar el catálogo: ${error.message}`
          : 'No se pudo guardar el catálogo.',
    };
  }

  return {
    code: 'INTERNAL_ERROR',
    message: error instanceof Error ? error.message : String(error),
  };
}
