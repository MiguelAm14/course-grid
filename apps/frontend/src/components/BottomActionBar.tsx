import type { ReactNode } from 'react';
import './BottomActionBar.css';

/**
 * Holds a screen's main action. On narrow screens it is fixed at the bottom and
 * reserves space so it never covers content (FR-036).
 */
export function BottomActionBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="cg-bottom-bar__spacer" aria-hidden="true" />
      <div className="cg-bottom-bar">{children}</div>
    </>
  );
}
