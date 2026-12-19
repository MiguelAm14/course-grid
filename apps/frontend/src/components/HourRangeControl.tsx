import { useId, useState } from 'react';
import type { HourRange } from '@course-grid/shared';
import {
  HALF_HOURS,
  HOUR_RANGE_PRESETS,
  formatHour,
  isOrderedRange,
  sameRange,
} from '../lib/hour-range';
import './HourRangeControl.css';

export interface HourRangeControlProps {
  value: HourRange;
  /** Called only with a range whose entry comes before its exit. */
  onChange: (next: HourRange) => void;
  /** Shows the Mañana, Tarde and Todo el día shortcuts. */
  presets?: boolean;
}

function Chevron() {
  return (
    <svg className="cg-hours__chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M7 10l5 5 5-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * «Entro después de» and «Salgo antes de» in half hours or without a limit
 * (FR-001, FR-030). A range whose entry is not before its exit stays on screen
 * with an explanation and is never sent (FR-005).
 */
export function HourRangeControl({ value, onChange, presets = false }: HourRangeControlProps) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);

  if (!sameRange(shown, value)) {
    setShown(value);
    setDraft(value);
  }

  const invalid = !isOrderedRange(draft);
  const errorId = `${id}-error`;

  function change(next: HourRange): void {
    setDraft(next);

    if (isOrderedRange(next) && !sameRange(next, value)) {
      onChange(next);
    }
  }

  function field(side: keyof HourRange, label: string) {
    const fieldId = `${id}-${side}`;

    return (
      <div className="cg-hours__field">
        <label htmlFor={fieldId}>{label}</label>
        <div className="cg-hours__select">
          <select
            id={fieldId}
            value={draft[side] ?? ''}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            onChange={(event) => change({ ...draft, [side]: event.target.value || null })}
          >
            <option value="">Sin límite</option>
            {HALF_HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {formatHour(hour)}
              </option>
            ))}
          </select>
          <Chevron />
        </div>
      </div>
    );
  }

  return (
    <div className="cg-hours">
      {presets && (
        <div className="cg-hours__presets" role="group" aria-label="Atajos de horas">
          {HOUR_RANGE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="cg-hours__preset"
              aria-pressed={sameRange(draft, preset.range)}
              onClick={() => change(preset.range)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div className="cg-hours__fields">
        {field('desde', 'Entro después de')}
        {field('hasta', 'Salgo antes de')}
      </div>

      {invalid && (
        <p id={errorId} className="cg-hours__error" role="alert">
          La hora de entrada tiene que ser antes que la de salida. No guardamos este cambio.
        </p>
      )}
    </div>
  );
}
