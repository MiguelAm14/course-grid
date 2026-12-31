/** Authenticated user exposed by the API (public projection of `User`). */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  photoUrl: string | null;
  /** Code of the account's career (`'1'`, `'a'`, `'Z'`…), or null until picked. */
  plan: string | null;
}

/** Response of `GET /api/auth/me`. */
export interface AuthSessionResponse {
  user: AuthUser;
  /** JWT expiration date in ISO 8601 format. */
  expiresAt: string;
}

/** Values of the `?auth=` query parameter when the Google flow fails. */
export type AuthRedirectError = 'oauth_failed';
