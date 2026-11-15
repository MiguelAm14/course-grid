import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from './auth-context';

/** Redirects anonymous visitors to the landing page. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === 'loading') {
    return <p className="loading">Cargando…</p>;
  }

  if (status === 'anonymous') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
