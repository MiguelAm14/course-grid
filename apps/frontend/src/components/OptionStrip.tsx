import { useEffect, useRef } from 'react';
import type { ScheduleCombination } from '@course-grid/shared';
import {
  combinationSignature,
  formatFreeTime,
  formatMinutes,
  toFacts,
} from '../lib/schedule-view';
import { BookmarkIcon } from './Button';
import { SchedulePreview } from './SchedulePreview';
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

  const last = combinations.length - 1;

  return (
    <div className="cg-strip">
      <button
        type="button"
        className="cg-strip__arrow"
        aria-label="Opción anterior"
        disabled={currentIndex === 0}
        onClick={() => onSelect(currentIndex - 1)}
      >
        <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
          <path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <ul className="cg-strip__list" aria-label="Opciones de horario">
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
                <SchedulePreview sections={combination.sections} colors={colors} />
                <span className="cg-strip__label" aria-hidden="true">
                  <strong>Sales {exit}</strong>
                  <span>
                    {free}
                    {saved && (
                      <span className="cg-strip__saved">
                        <BookmarkIcon filled />
                      </span>
                    )}
                  </span>
                </span>
                {saved && <span className="cg-visually-hidden">Guardado</span>}
              </button>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        className="cg-strip__arrow"
        aria-label="Opción siguiente"
        disabled={currentIndex >= last}
        onClick={() => onSelect(currentIndex + 1)}
      >
        <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
          <path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
