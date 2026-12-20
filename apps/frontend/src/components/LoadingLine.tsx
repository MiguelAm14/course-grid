import type { CSSProperties } from 'react';
import './LoadingLine.css';

/** Highlighter colours of the five strokes, left to right. */
const COLORS = [1, 2, 3, 5, 4];
const STEP_S = 0.18;

interface LoadingLineProps {
  /** What is loading, e.g. «Cargando tu avance…». */
  label: string;
}

/**
 * The wait inside a page (UX-01, FR-042): a row of highlighter strokes that
 * lights up as a wave next to a text naming what loads. Shows after 300 ms, so
 * a fast load never flashes; still under reduced motion.
 */
export function LoadingLine({ label }: LoadingLineProps) {
  return (
    <p className="cg-loading-line" role="status">
      <span className="cg-loading-line__row" aria-hidden="true">
        {COLORS.map((color, index) => (
          <span
            key={color}
            className={`cg-loading-line__stroke cg-hl-${color}`}
            style={{ '--cg-delay': `${index * STEP_S}s` } as CSSProperties}
          />
        ))}
      </span>
      {label}
    </p>
  );
}
