import { useSearchParams } from 'react-router-dom';
import { OverlapDemo } from '../components/OverlapDemo';
import { ThemeToggle } from '../components/ThemeToggle';
import { buildLoginUrl } from '../lib/api';
import './LoginPage.css';

/** Landing page for visitors without a session. */
export function LoginPage() {
  const [searchParams] = useSearchParams();
  const failed = searchParams.get('auth') === 'oauth_failed';

  return (
    <div className="cg-login">
      <header className="cg-login__bar">
        <span className="cg-login__logo">Course Grid</span>
        <ThemeToggle />
      </header>

      <main className="cg-login__sheet">
        <div className="cg-login__copy">
          <h1>Ninguna clase encima de otra.</h1>
          <p className="cg-login__lead">
            Elige las materias de tu semestre y Course Grid te muestra todos los
            horarios del ITLALAGUNA donde nada se empalma.
          </p>

          {failed && (
            <p role="alert" className="cg-login__error">
              No pudimos iniciar sesión con Google. Inténtalo de nuevo.
            </p>
          )}

          <a className="cg-button cg-button--primary" href={buildLoginUrl()}>
            Iniciar sesión con Google
          </a>
          <p className="cg-login__note">
            Entras con tu cuenta de Google. Tu avance y tus horarios se guardan solos.
          </p>
        </div>

        <OverlapDemo />
      </main>
    </div>
  );
}
