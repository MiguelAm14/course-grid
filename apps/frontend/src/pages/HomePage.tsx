import { Link } from 'react-router-dom';

/** Interim Inicio for signed-in students; the step board comes with UX-4. */
export function HomePage() {
  return (
    <div className="cg-home">
      <h1>Inicio</h1>
      <p>Usa las pestañas de arriba para recorrer el flujo: avance, materias, horarios y guardados.</p>
      <p>
        <Link to="/progress">Empezar por Mi avance</Link>
      </p>
    </div>
  );
}
