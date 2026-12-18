import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './Button.css';

/**
 * - `primary`: solid ink, only for the next step of the flow.
 * - `secondary`: outline, for everything else.
 * - `saved`: yellow with a bookmark, only for the «Guardado» state.
 * - `danger`: destructive actions.
 * - `ghost`: low-emphasis actions inside cards and lists.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'saved' | 'danger' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: ReactNode;
}

export function BookmarkIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M4 2.5h8v11l-4-2.8-4 2.8z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Button({
  variant = 'secondary',
  icon,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const leading =
    icon ?? (variant === 'saved' ? <BookmarkIcon filled /> : null);

  return (
    <button
      type={type}
      className={`cg-button cg-button--${variant}${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {leading}
      {children}
    </button>
  );
}
