import { Outlet, useLocation } from 'react-router-dom';
import { useStudentData } from '../data/student-data-context';
import { FolderTabs } from './FolderTabs';
import { TopBar } from './TopBar';
import './AppLayout.css';

/** Persistent shell: top bar, folder tabs and the page on a white sheet. */
export function AppLayout() {
  const { selectedCount, savedCount } = useStudentData();
  const { pathname } = useLocation();
  /** Inicio and the profile are not a tab: they sit on the desk, without a sheet. */
  const onDesk = pathname === '/' || pathname === '/profile';

  return (
    <div className="cg-layout">
      <a className="cg-layout__skip" href="#contenido">
        Saltar al contenido
      </a>
      <header className="cg-layout__header">
        <TopBar />
        <FolderTabs
          tabs={[
            { to: '/progress', label: 'Mi avance' },
            { to: '/preferences', label: 'Materias', count: selectedCount },
            { to: '/schedules', label: 'Horarios' },
            { to: '/saved-schedules', label: 'Guardados', count: savedCount },
          ]}
        />
      </header>
      <main id="contenido" className={`cg-layout__sheet${onDesk ? ' cg-layout__sheet--desk' : ''}`} tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
