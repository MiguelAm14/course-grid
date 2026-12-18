const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export { API_URL };

/** Full URL of the Google OAuth entrypoint. */
export function buildLoginUrl(): string {
  return `${API_URL}/auth/google`;
}

/** HTTP error raised by `apiFetch` when the response is not 2xx. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type UnauthorizedHandler = (path: string) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers who reacts when the API answers 401 during use (the session
 * expired). `AuthProvider` uses it to mark the session as anonymous.
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/** Fetches a JSON endpoint sending the session cookie. */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      unauthorizedHandler?.(path);
    }

    throw new ApiError(
      response.status,
      `Request to ${path} failed with status ${response.status}.`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
