import { Link } from 'react-router-dom';
import { ThemeToggle } from '../components/ThemeToggle';
import '../components/AppLayout.css';
import './PrivacyPage.css';

const CONTACT = 'mayent.dev@gmail.com';

/**
 * Public privacy notice (DE-01, FR-020). It opens with or without a session,
 * so it lives outside SessionRoot; Google asks for it to publish the consent
 * screen.
 */
export function PrivacyPage() {
  return (
    <div className="cg-layout cg-privacy">
      <header className="cg-layout__header">
        <div className="cg-privacy__bar">
          <Link className="cg-privacy__logo" to="/">
            Course Grid
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="cg-layout__sheet cg-privacy__sheet">
        <article className="cg-privacy__content">
          <header>
            <h1>Aviso de privacidad</h1>
            <p className="cg-privacy__lead">
              Course Grid no es un servicio oficial del Instituto Tecnológico de
              La Laguna. Aquí te contamos qué datos guarda, para qué y cómo
              borrarlos.
            </p>
          </header>

          <section>
            <h2>Qué guardamos</h2>
            <ul>
              <li>
                <strong>De tu cuenta de Google:</strong> tu nombre, tu correo y
                tu foto de perfil. Nunca vemos tu contraseña ni nada más de tu
                cuenta.
              </li>
              <li>
                <strong>Lo que tú capturas:</strong> las materias que marcas
                como aprobadas, las que eliges para tu horario, los profesores
                que quitas, tu rango de horas y los horarios que guardas.
              </li>
            </ul>
          </section>

          <section>
            <h2>Modo invitado</h2>
            <p>
              Puedes usar Course Grid sin cuenta de Google con «Continuar como
              invitado». Guardamos lo mismo que para una cuenta (tu avance,
              tus materias, tu rango de horas y tus horarios), pero no tu
              nombre, tu correo ni tu foto, y tampoco la dirección de red desde
              la que entras.
            </p>
            <ul>
              <li>
                Lo que haces queda ligado a ese navegador mediante una cookie;
                no lo verás desde otro dispositivo.
              </li>
              <li>
                Se borra al momento si eliges «Salir del modo invitado», y
                también cuando pasan 15 días sin que lo uses.
              </li>
              <li>
                Si entras con Google, lo que hiciste como invitado se queda en
                tu cuenta.
              </li>
            </ul>
          </section>

          <section>
            <h2>Para qué lo usamos</h2>
            <p>
              Solo para mostrarte tu avance y armar tus horarios. No vendemos ni
              compartimos tus datos, no mostramos anuncios y no los usamos para
              nada más.
            </p>
          </section>

          <section>
            <h2>Dónde se guarda</h2>
            <p>
              En servidores de proveedores en la nube ubicados en Estados
              Unidos. La conexión siempre va cifrada. Como en cualquier sitio,
              esos proveedores pueden registrar datos técnicos de las visitas,
              como la dirección IP, para operar el servicio.
            </p>
          </section>

          <section>
            <h2>Cookies</h2>
            <p>
              Usamos una sola cookie, la de tu sesión, para que no tengas que
              entrar cada vez; dura 7 días (15 si usas el modo invitado). Tu navegador también recuerda el
              tema claro u oscuro y los colores de tus materias. No usamos
              cookies de rastreo ni herramientas de analítica.
            </p>
          </section>

          <section>
            <h2>La oferta de materias</h2>
            <p>
              Los grupos, horarios y profesores vienen del portal público de
              horarios del Tec. No incluyen datos de alumnos.
            </p>
          </section>

          <section>
            <h2>Borrar tus datos</h2>
            <p>
              Escribe a <a href={`mailto:${CONTACT}`}>{CONTACT}</a> desde el
              correo de tu cuenta y borraremos tu cuenta y todo lo que
              guardaste en un plazo de 7 días. Cerrar sesión no borra tus datos.
            </p>
          </section>

          <p className="cg-privacy__updated">
            Si este aviso cambia, actualizaremos la fecha. Última actualización:
            20 de diciembre de 2026.
          </p>

          <Link className="cg-privacy__back" to="/">
            Volver a Course Grid
          </Link>
        </article>
      </main>
    </div>
  );
}
