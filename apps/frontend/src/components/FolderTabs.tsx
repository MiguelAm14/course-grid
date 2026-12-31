import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import './FolderTabs.css';

export interface FolderTab {
  to: string;
  label: string;
  /** Number shown next to the label; hidden when 0 or missing (FR-003). */
  count?: number;
}

/** Folder-style tabs in the order of the flow (FR-001, FR-002). */
export function FolderTabs({
  tabs,
  disabled = false,
}: {
  tabs: FolderTab[];
  /** Shown switched off while the student has not picked a career. */
  disabled?: boolean;
}) {
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  /** The counters arrive after the tabs and make them wider. */
  const counts = tabs.map((tab) => tab.count ?? 0).join(',');

  // On a narrow screen the tabs scroll sideways: keep the current one in view.
  useEffect(() => {
    const reveal = () => {
      const nav = navRef.current;
      const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');

      if (!nav || !current) {
        return;
      }

      const start = current.offsetLeft;
      const end = start + current.offsetWidth;

      if (start < nav.scrollLeft || end > nav.scrollLeft + nav.clientWidth) {
        nav.scrollLeft = Math.max(0, end - nav.clientWidth + 16);
      }
    };

    reveal();
    // The web font can also widen the tabs once it loads.
    let active = true;
    void document.fonts?.ready.then(() => active && reveal());
    return () => {
      active = false;
    };
  }, [pathname, counts]);

  return (
    <nav ref={navRef} className="cg-tabs" aria-label="Principal">
      <ul>
        {tabs.map((tab) => (
          <li key={tab.to}>
            {disabled ? (
              <span className="cg-tabs__tab" aria-disabled="true">
                {tab.label}
              </span>
            ) : (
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
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
