import { useEffect, useRef } from 'react';
import type { ScheduleCombination } from '@course-grid/shared';
import {
  combinationSignature,
  formatFreeTime,
  formatMinutes,
  toFacts,
} from '../lib/schedule-view';
import { WeekCalendar } from './WeekCalendar';
import './OptionStrip.css';

export interface OptionStripProps {
  combinations: ScheduleCombination[];
  currentIndex: number;
  /** Signatures (see `combinationSignature`) of the saved combinations. */
  savedSignatures: Set<string>;
  colors: Record<string, number>;
  onSelect: (index: number) => void;
}

/** Thumbnails of the received combinations, labelled by exit time (FR-026). */
export function OptionStrip({
  combinations,
  currentIndex,
  savedSignatures,
  colors,
  onSelect,
}: OptionStripProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    refs.current[currentIndex]?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [currentIndex]);

  return (
    <ul className="cg-strip" aria-label="Opciones de horario">
      {combinations.map((combination, index) => {
        const facts = toFacts(combination.sections);
        const saved = savedSignatures.has(
          combinationSignature(combination.sections.map((s) => s.offeringId)),
        );
        const exit = facts.exitMin === null ? '—' : formatMinutes(facts.exitMin);
        const free = formatFreeTime(facts.freeMinutesWeekly);

        return (
          <li key={combination.id}>
            <button
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="button"
              className={`cg-strip__item${index === currentIndex ? ' is-current' : ''}`}
              aria-current={index === currentIndex ? 'true' : undefined}
              aria-label={`Opción ${index + 1}, sales a las ${exit}, ${free}${saved ? ', guardado' : ''}`}
              onClick={() => onSelect(index)}
            >
              <WeekCalendar
                sections={combination.sections}
                colors={colors}
                variant="mini"
                label={`Vista previa de la opción ${index + 1}`}
              />
              <span className="cg-strip__label" aria-hidden="true">
                <strong>{exit}</strong> · {free}
              </span>
              {saved && (
                <span className="cg-strip__saved" aria-hidden="true">
                  Guardado
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
