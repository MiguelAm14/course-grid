import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { useStudentData } from '../data/student-data-context';
import { FolderTabs } from './FolderTabs';
import { GuestNotice } from './GuestNotice';
import { TopBar } from './TopBar';
import './AppLayout.css';

/** Persistent shell: top bar, folder tabs and the page on a white sheet. */
export function AppLayout() {
  const { selectedCount, savedCount } = useStudentData();
  const { pathname } = useLocation();
  const { user } = useAuth();
  // Closing the notice lasts until the next load, so it comes back every visit.
  const [noticeClosed, setNoticeClosed] = useState(false);
  /** Inicio is not a tab: it sits on the desk, without a sheet. */
  const onDesk = pathname === '/';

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
        {user?.isGuest && !noticeClosed && (
          <GuestNotice onClose={() => setNoticeClosed(true)} />
        )}
        <Outlet />
      </main>
    </div>
  );
}
