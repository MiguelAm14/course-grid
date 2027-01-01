import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { OnboardingLayout } from '../components/OnboardingLayout';
import { LoadingWeek } from '../components/LoadingWeek';
import { useToast } from '../components/toast-context';
import { StudentDataProvider } from '../data/StudentDataProvider';
import { ChoosePlanPage } from '../pages/ChoosePlanPage';
import { LoginPage } from '../pages/LoginPage';
import { useAuth } from './auth-context';

const RETURN_KEY = 'cg-return-to';
/** After this long the session check is probably waiting for the server to wake up. */
export const WAKE_HINT_DELAY_MS = 5_000;

function isInternalPath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//');
}

/**
 * «Cargando…» while the session is checked, under a week that fills itself in.
 * On the free hosting plan the server sleeps and takes about a minute to wake,
 * so a slow check gets a line that explains the wait (spec 009, FR-006). Only
 * the texts are announced: the week is decorative.
 */
function SessionLoading() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), WAKE_HINT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="cg-loading cg-loading--session">
      <LoadingWeek />
      <div role="status">
        <p>Cargando…</p>
        {slow && (
          <p className="cg-loading__hint">
            Estamos encendiendo el servidor; puede tardar hasta un minuto.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Root of every route. Anonymous visitors see the sign-in on `/` and are sent
 * there from any other path, remembering where they were going (also when the
 * session expires while using the app). Signed-in students get the layout.
 */
export function SessionRoot() {
  const { status, user } = useAuth();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const merged = new URLSearchParams(search).get('auth') === 'merged';

  // The Google callback merged a guest into an existing account (spec 011).
  useEffect(() => {
    if (status === 'authenticated' && merged) {
      showToast({ message: 'Agregamos lo que hiciste como invitado a tu cuenta.' });
      navigate(pathname, { replace: true });
    }
  }, [status, merged, pathname, navigate, showToast]);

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
    return <SessionLoading />;
  }

  if (status === 'anonymous') {
    return pathname === '/' ? <LoginPage /> : null;
  }

  // No career yet: pick one before any tab (spec 010, FR-012).
  if (user?.plan === null) {
    return (
      <OnboardingLayout>
        <ChoosePlanPage />
      </OnboardingLayout>
    );
  }

  // Keyed by the career: changing it reloads every tab's data from scratch.
  return (
    <StudentDataProvider key={user?.plan} plan={user?.plan ?? ''}>
      <AppLayout />
    </StudentDataProvider>
  );
}
