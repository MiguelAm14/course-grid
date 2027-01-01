import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { AuthSessionResponse, AuthUser } from '@course-grid/shared';
import { apiFetch, buildLoginUrl, setUnauthorizedHandler } from '../lib/api';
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

  // A 401 while the app is in use means the session expired (Edge Case).
  // `/auth/me` handles its own 401 above.
  useEffect(() => {
    setUnauthorizedHandler((path) => {
      if (path === '/auth/me' || path === '/auth/logout') {
        return;
      }

      setUser(null);
      setStatus('anonymous');
    });

    return () => setUnauthorizedHandler(null);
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

  const startGuest = useCallback(async () => {
    const session = await apiFetch<AuthSessionResponse>('/auth/guest', {
      method: 'POST',
    });
    setUser(session.user);
    setStatus('authenticated');
  }, []);

  const leaveGuest = useCallback(async () => {
    await apiFetch<void>('/auth/guest', { method: 'DELETE' });
    setUser(null);
    setStatus('anonymous');
  }, []);

  const setUserPlan = useCallback((plan: string) => {
    setUser((current) => (current ? { ...current, plan } : current));
  }, []);

  const value = useMemo(
    () => ({ status, user, login, logout, startGuest, leaveGuest, setUserPlan }),
    [status, user, login, logout, startGuest, leaveGuest, setUserPlan],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
