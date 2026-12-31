import {
  BadGatewayException,
  ConflictException,
  HttpException,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  classifyScrapeError,
  formatErrorMessage,
  parseErrorMessage,
  ScrapeError,
  toHttpException,
} from './scrape-error.js';

function axiosError(): Error {
  return Object.assign(new Error('timeout'), {
    isAxiosError: true,
    code: 'ETIMEDOUT',
  });
}

function prismaError(): Error {
  const error = new Error('unique constraint failed');
  error.name = 'PrismaClientKnownRequestError';
  return error;
}

describe('classifyScrapeError', () => {
  it('keeps the code and message of a ScrapeError', () => {
    expect(
      classifyScrapeError(new ScrapeError('EMPTY_RESULT', 'sin ofertas')),
    ).toEqual({ code: 'EMPTY_RESULT', message: 'sin ofertas' });
  });

  it('classifies axios failures as PORTAL_UNAVAILABLE', () => {
    expect(classifyScrapeError(axiosError())).toEqual({
      code: 'PORTAL_UNAVAILABLE',
      message: expect.stringContaining('timeout'),
    });
  });

  it('classifies Prisma failures as PERSISTENCE_FAILED', () => {
    expect(classifyScrapeError(prismaError())).toEqual({
      code: 'PERSISTENCE_FAILED',
      message: expect.stringContaining('unique constraint'),
    });
  });

  it('classifies unknown errors as INTERNAL_ERROR', () => {
    expect(classifyScrapeError(new Error('boom'))).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'boom',
    });
  });

  it('handles non-error values', () => {
    expect(classifyScrapeError('boom')).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'boom',
    });
  });
});

describe('formatErrorMessage / parseErrorMessage', () => {
  it('round-trips a code and message', () => {
    const stored = formatErrorMessage('PORTAL_UNAVAILABLE', 'timeout');

    expect(stored).toBe('PORTAL_UNAVAILABLE: timeout');
    expect(parseErrorMessage(stored)).toEqual({
      code: 'PORTAL_UNAVAILABLE',
      message: 'timeout',
    });
  });

  it('keeps multi-line messages', () => {
    const stored = formatErrorMessage('INTERNAL_ERROR', 'line 1\nline 2');

    expect(parseErrorMessage(stored)).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'line 1\nline 2',
    });
  });

  it('returns a null code for an unknown prefix', () => {
    expect(parseErrorMessage('SOMETHING_ELSE: hello')).toEqual({
      code: null,
      message: 'SOMETHING_ELSE: hello',
    });
  });

  it('returns nulls for an empty value', () => {
    expect(parseErrorMessage(null)).toEqual({ code: null, message: null });
    expect(parseErrorMessage('')).toEqual({ code: null, message: null });
  });
});

describe('toHttpException', () => {
  it('maps ALREADY_RUNNING to 409', () => {
    const error = toHttpException(
      new ScrapeError('ALREADY_RUNNING', 'en curso'),
    );

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getStatus()).toBe(409);
  });

  it('maps portal and parse failures to 502', () => {
    for (const code of [
      'PORTAL_UNAVAILABLE',
      'EMPTY_RESULT',
      'PARSE_FAILED',
    ] as const) {
      const error = toHttpException(new ScrapeError(code, 'falló'));

      expect(error).toBeInstanceOf(BadGatewayException);
      expect(error.getStatus()).toBe(502);
    }
  });

  it('maps persistence and internal failures to 500', () => {
    for (const code of [
      'PERSISTENCE_FAILED',
      'INTERNAL_ERROR',
      'STALE_RUN_RECOVERED',
    ] as const) {
      const error = toHttpException(new ScrapeError(code, 'falló'));

      expect(error).toBeInstanceOf(InternalServerErrorException);
      expect(error.getStatus()).toBe(500);
    }
  });

  it('passes through an existing HttpException', () => {
    const original = new ConflictException('original');

    expect(toHttpException(original)).toBe(original);
  });

  it('falls back to 500 for unknown errors', () => {
    const error = toHttpException(new Error('boom'));

    expect(error).toBeInstanceOf(InternalServerErrorException);
    expect(error.getStatus()).toBe(500);
    expect(error).toBeInstanceOf(HttpException);
  });
});

describe('PORTAL_BLOCKED', () => {
  it('is kept by classifyScrapeError', () => {
    expect(
      classifyScrapeError(new ScrapeError('PORTAL_BLOCKED', 'HTTP 403')),
    ).toEqual({ code: 'PORTAL_BLOCKED', message: 'HTTP 403' });
  });

  it('maps to 503, apart from PORTAL_UNAVAILABLE (502)', () => {
    expect(
      toHttpException(new ScrapeError('PORTAL_BLOCKED', 'x')),
    ).toBeInstanceOf(ServiceUnavailableException);
    expect(
      toHttpException(new ScrapeError('PORTAL_UNAVAILABLE', 'x')),
    ).toBeInstanceOf(BadGatewayException);
  });

  it('survives the stored message round trip', () => {
    expect(
      parseErrorMessage(formatErrorMessage('PORTAL_BLOCKED', 'HTTP 429')),
    ).toEqual({ code: 'PORTAL_BLOCKED', message: 'HTTP 429' });
  });
});
