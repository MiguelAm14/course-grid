import { NavLink } from 'react-router-dom';
import './FolderTabs.css';

export interface FolderTab {
  to: string;
  label: string;
  /** Number shown next to the label; hidden when 0 or missing (FR-003). */
  count?: number;
}

/** Folder-style tabs in the order of the flow (FR-001, FR-002). */
export function FolderTabs({ tabs }: { tabs: FolderTab[] }) {
  return (
    <nav className="cg-tabs" aria-label="Principal">
      <ul>
        {tabs.map((tab) => (
          <li key={tab.to}>
            <NavLink to={tab.to} className="cg-tabs__tab">
              {tab.label}
              {tab.count ? (
                <span className="cg-tabs__count">
                  <span className="cg-visually-hidden"> (</span>
                  {tab.count}
                  <span className="cg-visually-hidden">)</span>
                </span>
              ) : null}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
