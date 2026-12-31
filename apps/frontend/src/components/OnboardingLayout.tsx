import type { ReactNode } from 'react';
import { FolderTabs } from './FolderTabs';
import { TopBar } from './TopBar';
import './AppLayout.css';

/**
 * The shell while the student has not picked a career (spec 010, FR-012): the
 * top bar works (so they can sign out) and the four tabs are shown switched
 * off. It needs no student data, so it sits outside `StudentDataProvider`.
 */
export function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="cg-layout">
      <a className="cg-layout__skip" href="#contenido">
        Saltar al contenido
      </a>
      <header className="cg-layout__header">
        <TopBar />
        <FolderTabs
          disabled
          tabs={[
            { to: '/progress', label: 'Mi avance' },
            { to: '/preferences', label: 'Materias' },
            { to: '/schedules', label: 'Horarios' },
            { to: '/saved-schedules', label: 'Guardados' },
          ]}
        />
      </header>
      <main id="contenido" className="cg-layout__sheet" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
