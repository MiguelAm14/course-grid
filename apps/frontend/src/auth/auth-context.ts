import { createContext, useContext } from 'react';
import type { AuthUser } from '@course-grid/shared';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  login: () => void;
  logout: () => Promise<void>;
  /** Starts guest mode (spec 011). Rejects with `ApiError`; 429 = too many guests. */
  startGuest: () => Promise<void>;
  /** Leaves guest mode: the server deletes the guest and its data. */
  leaveGuest: () => Promise<void>;
  /** Records the career the account just picked, without reloading the session. */
  setUserPlan: (plan: string) => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

/** Reads the authentication state. Must be used inside `AuthProvider`. */
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }

  return value;
}
