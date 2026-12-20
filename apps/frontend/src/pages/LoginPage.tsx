import { Link, useSearchParams } from "react-router-dom";
import { OptionsTeaser } from "../components/OptionsTeaser";
import { ThemeToggle } from "../components/ThemeToggle";
import { buildLoginUrl } from "../lib/api";
import "../components/AppLayout.css";
import "../components/FolderTabs.css";
import "./LoginPage.css";

const TABS = ["Mi avance", "Materias", "Horarios", "Guardados"];

/**
 * Landing page for visitors without a session: the same desk, tabs and sheet
 * as the app, with the tabs switched off until the student signs in.
 */
export function LoginPage() {
  const [searchParams] = useSearchParams();
  const failed = searchParams.get("auth") === "oauth_failed";

  return (
    <div className="cg-layout cg-login">
      <header className="cg-layout__header">
        <div className="cg-login__bar">
          <span className="cg-login__logo">Course Grid</span>
          <ThemeToggle />
        </div>
        <div className="cg-tabs cg-login__tabs" aria-hidden="true">
          <ul>
            {TABS.map((tab) => (
              <li key={tab}>
                <span className="cg-tabs__tab">{tab}</span>
              </li>
            ))}
          </ul>
        </div>
      </header>

      <main className="cg-layout__sheet cg-login__sheet">
        <div className="cg-login__copy">
          <h1>Arma tu horario como tú lo quieres.</h1>
          <p className="cg-login__lead">
            Elige tus materias, compara los horarios posibles y guarda los que
            más te convengan.
          </p>

          {failed && (
            <p role="alert" className="cg-login__error">
              No pudimos iniciar sesión con Google. Inténtalo de nuevo.
            </p>
          )}

          <a className="cg-button cg-button--primary" href={buildLoginUrl()}>
            Iniciar sesión con Google
          </a>

          <Link className="cg-login__privacy" to="/privacidad">
            Aviso de privacidad
          </Link>
        </div>

        <OptionsTeaser />
      </main>
    </div>
  );
}
