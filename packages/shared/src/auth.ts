/** Authenticated user exposed by the API (public projection of `User`). */
export interface AuthUser {
  id: string;
  /** Null only for a guest. */
  email: string | null;
  /** Null only for a guest. */
  name: string | null;
  photoUrl: string | null;
  /** Code of the account's career (`'1'`, `'a'`, `'Z'`…), or null until picked. */
  plan: string | null;
  /** True while the account has no Google identity (spec 011). */
  isGuest: boolean;
}

/** Response of `GET /api/auth/me`. */
export interface AuthSessionResponse {
  user: AuthUser;
  /** JWT expiration date in ISO 8601 format. */
  expiresAt: string;
}

/** Values of the `?auth=` query parameter when the Google flow fails. */
export type AuthRedirectError = 'oauth_failed';

/** Values of the `?auth=` query parameter after the Google callback. */
export type AuthRedirectResult = AuthRedirectError | 'merged';
