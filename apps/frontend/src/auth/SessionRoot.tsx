import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { LoginPage } from '../pages/LoginPage';
import { useAuth } from './auth-context';

const RETURN_KEY = 'cg-return-to';

function isInternalPath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//');
}

/**
 * Root of every route. Anonymous visitors see the sign-in on `/` and are sent
 * there from any other path, remembering where they were going (also when the
 * session expires while using the app). Signed-in students get the layout.
 */
export function SessionRoot() {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (status === 'anonymous' && pathname !== '/') {
      try {
        window.sessionStorage.setItem(RETURN_KEY, `${pathname}${search}`);
      } catch {
        // Without storage the student lands on Inicio after signing in.
      }
      navigate('/', { replace: true });
    }
  }, [status, pathname, search, navigate]);

  useEffect(() => {
    if (status !== 'authenticated' || pathname !== '/') {
      return;
    }

    try {
      const target = window.sessionStorage.getItem(RETURN_KEY);

      if (target) {
        window.sessionStorage.removeItem(RETURN_KEY);

        if (isInternalPath(target)) {
          navigate(target, { replace: true });
        }
      }
    } catch {
      // Nothing to restore.
    }
  }, [status, pathname, navigate]);

  if (status === 'loading') {
    return <p className="cg-loading">Cargando…</p>;
  }

  if (status === 'anonymous') {
    return pathname === '/' ? <LoginPage /> : null;
  }

  return (
    <StudentDataProvider>
      <AppLayout />
    </StudentDataProvider>
  );
}
