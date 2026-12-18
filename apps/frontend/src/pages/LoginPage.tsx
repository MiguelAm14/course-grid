import { useSearchParams } from 'react-router-dom';
import { buildLoginUrl } from '../lib/api';
import './LoginPage.css';

/** Landing page for visitors without a session. */
export function LoginPage() {
  const [searchParams] = useSearchParams();
  const failed = searchParams.get('auth') === 'oauth_failed';

  return (
    <main className="cg-login">
      <div className="cg-login__sheet">
        <h1>Course Grid</h1>
        <p>Genera tu horario sin empalmes.</p>

        {failed && (
          <p role="alert" className="cg-login__error">
            No pudimos iniciar sesión con Google. Inténtalo de nuevo.
          </p>
        )}

        <a className="cg-button cg-button--primary" href={buildLoginUrl()}>
          Iniciar sesión con Google
        </a>
      </div>
    </main>
  );
}
