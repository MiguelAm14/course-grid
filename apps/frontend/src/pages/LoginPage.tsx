import { useSearchParams } from 'react-router-dom';
import type { CourseSession } from '@course-grid/shared';
import { ThemeToggle } from '../components/ThemeToggle';
import { WeekCalendar } from '../components/WeekCalendar';
import { buildLoginUrl } from '../lib/api';
import type { ViewSection } from '../lib/schedule-view';
import './LoginPage.css';

function demo(
  id: string,
  dias: Array<CourseSession['dia']>,
  horaInicio: string,
  horaFin: string,
): ViewSection {
  return {
    offeringId: id,
    subjectId: id,
    clave: id,
    materia: id,
    seccion: 'A',
    profesor: '',
    horarios: dias.map((dia) => ({ dia, horaInicio, horaFin, salon: '' })),
  };
}

/** Made-up week that only illustrates what the app produces. */
const SAMPLE: ViewSection[] = [
  demo('a', ['Lunes', 'Martes', 'Miércoles', 'Jueves'], '07:00', '08:00'),
  demo('b', ['Lunes', 'Miércoles'], '08:00', '10:00'),
  demo('c', ['Martes', 'Jueves'], '08:00', '10:00'),
  demo('d', ['Viernes'], '07:00', '10:00'),
  demo('e', ['Lunes', 'Miércoles'], '10:00', '12:00'),
  demo('f', ['Martes', 'Jueves'], '11:00', '12:00'),
];
const SAMPLE_COLORS = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5 };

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
          <h1>Tu horario, sin empalmes</h1>
          <p className="cg-login__lead">
            Marca lo que ya aprobaste, elige las materias del semestre y compara
            todas las combinaciones posibles. Guarda las que te gusten.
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
            Entras con tu cuenta de Google y tu avance queda guardado.
          </p>
        </div>

        <div className="cg-login__demo" aria-hidden="true">
          <WeekCalendar sections={SAMPLE} colors={SAMPLE_COLORS} variant="mini" />
        </div>
      </main>
    </div>
  );
}
