import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { buildLoginUrl } from '../lib/api';

/** Landing page with the Google sign-in button. */
export function HomePage() {
  const { status } = useAuth();
  const [searchParams] = useSearchParams();
  const failed = searchParams.get('auth') === 'oauth_failed';

  return (
    <main className="home">
      <h1>Course Grid</h1>
      <p className="tagline">Genera tu horario sin empalmes.</p>

      {failed && (
        <p role="alert" className="error-banner">
          No pudimos iniciar sesión con Google. Inténtalo de nuevo.
        </p>
      )}

      {status === 'authenticated' ? (
        <nav className="session-links">
          <a className="button-secondary" href="/progress">
            Mi avance
          </a>
          <a className="button-secondary" href="/preferences">
            Preferencias
          </a>
          <a className="button-secondary" href="/schedules">
            Horarios
          </a>
          <a className="button-secondary" href="/saved-schedules">
            Mis Horarios
          </a>
          <a className="button-secondary" href="/profile">
            Ir a mi perfil
          </a>
        </nav>
      ) : (
        <a className="button-google" href={buildLoginUrl()}>
          Iniciar sesión con Google
        </a>
      )}
    </main>
  );
}
