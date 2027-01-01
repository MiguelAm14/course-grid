import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { Button } from "../components/Button";
import { OptionsTeaser } from "../components/OptionsTeaser";
import { ThemeToggle } from "../components/ThemeToggle";
import { ApiError, buildLoginUrl } from "../lib/api";
import "../components/AppLayout.css";
import "../components/FolderTabs.css";
import "./LoginPage.css";

function AlertIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 5.5v5.5M10 13.6v.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const TABS = ["Mi avance", "Materias", "Horarios", "Guardados"];

/**
 * Landing page for visitors without a session: the same desk, tabs and sheet
 * as the app, with the tabs switched off until the student signs in.
 */
export function LoginPage() {
  const [searchParams] = useSearchParams();
  const { startGuest } = useAuth();
  const failed = searchParams.get("auth") === "oauth_failed";
  const [starting, setStarting] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);

  async function continueAsGuest() {
    setStarting(true);
    setGuestError(null);

    try {
      await startGuest();
    } catch (error) {
      setGuestError(
        error instanceof ApiError && error.status === 429
          ? "Se crearon muchas cuentas de invitado desde esta red. Espera unos minutos o entra con Google."
          : "No pudimos entrar como invitado. Inténtalo de nuevo.",
      );
      setStarting(false);
    }
  }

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
              <AlertIcon />
              <span>No pudimos iniciar sesión con Google. Inténtalo de nuevo.</span>
            </p>
          )}

          {guestError && (
            <p role="alert" className="cg-login__error">
              <AlertIcon />
              <span>{guestError}</span>
            </p>
          )}

          <div className="cg-login__actions">
            <a className="cg-button cg-button--primary" href={buildLoginUrl()}>
              Iniciar sesión con Google
            </a>
            <Button
              variant="secondary"
              disabled={starting}
              onClick={() => void continueAsGuest()}
            >
              Continuar como invitado
            </Button>
          </div>

          <Link className="cg-login__privacy" to="/privacidad">
            Aviso de privacidad
          </Link>
        </div>

        <OptionsTeaser />
      </main>
    </div>
  );
}
