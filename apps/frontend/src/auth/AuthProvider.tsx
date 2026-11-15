import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { AuthSessionResponse, AuthUser } from '@course-grid/shared';
import { apiFetch, buildLoginUrl } from '../lib/api';
import { AuthContext } from './auth-context';
import type { AuthStatus } from './auth-context';

/** Loads the current session on mount and exposes login/logout actions. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;

    apiFetch<AuthSessionResponse>('/auth/me')
      .then((session) => {
        if (active) {
          setUser(session.user);
          setStatus('authenticated');
        }
      })
      .catch(() => {
        if (active) {
          setStatus('anonymous');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(() => {
    window.location.assign(buildLoginUrl());
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' });
    } catch {
      // The session may already be invalid; clearing the local state is enough.
    }

    setUser(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo(
    () => ({ status, user, login, logout }),
    [status, user, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
