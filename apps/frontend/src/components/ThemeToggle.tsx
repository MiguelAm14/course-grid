import { useTheme } from '../theme/theme-context';
import './ThemeToggle.css';

/** Switches between light and dark mode; its name says what it will switch to. */
export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const toDark = theme === 'light';

  return (
    <button
      type="button"
      className="cg-theme-toggle"
      aria-label={toDark ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
      onClick={toggleTheme}
    >
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        {toDark ? (
          <path
            d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        ) : (
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <circle cx="10" cy="10" r="3.6" />
            <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" />
          </g>
        )}
      </svg>
    </button>
  );
}
