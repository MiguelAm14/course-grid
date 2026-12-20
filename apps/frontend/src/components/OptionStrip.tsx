import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ScheduleCombination } from '@course-grid/shared';
import {
  combinationSignature,
  formatFreeAmount,
  formatFreeTime,
  formatMinutes,
  toFacts,
  toPreviewRange,
} from '../lib/schedule-view';
import { BookmarkIcon } from './Button';
import { OverlapChip } from './OverlapMark';
import { SchedulePreview } from './SchedulePreview';
import './OptionStrip.css';

/** Above this many options the strip only renders the ones near the viewport. */
export const VIRTUALIZE_ABOVE = 150;
/** Options rendered on each side of the centre when virtualized. */
const WINDOW_RADIUS = 30;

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
  const list = useRef<HTMLUListElement>(null);
  const frame = useRef<number | undefined>(undefined);
  // Where the student scrolled to; only valid while the current option is the
  // one it was recorded for, so choosing an option recentres the window.
  const [scrolled, setScrolled] = useState<{ anchor: number; centre: number } | null>(null);
  // One range for every thumbnail, so they all measure the same.
  const range = useMemo(
    () => toPreviewRange(combinations.map((combination) => combination.sections)),
    [combinations],
  );

  // Also on a new list (another sort or setting): the current option keeps its
  // index but the thumbnails moved, so bring it back into view.
  useEffect(() => {
    refs.current[currentIndex]?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [currentIndex, combinations]);

  const last = combinations.length - 1;
  const virtual = combinations.length > VIRTUALIZE_ABOVE;
  const centre = scrolled && scrolled.anchor === currentIndex ? scrolled.centre : currentIndex;
  const from = virtual ? Math.max(0, centre - WINDOW_RADIUS) : 0;
  const to = virtual ? Math.min(combinations.length, centre + WINDOW_RADIUS + 1) : combinations.length;

  useEffect(
    () => () => {
      if (frame.current !== undefined) {
        cancelAnimationFrame(frame.current);
      }
    },
    [],
  );

  const onScroll = () => {
    if (!virtual || frame.current !== undefined) {
      return;
    }

    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      const element = list.current;
      const items = element?.querySelectorAll<HTMLElement>('li[data-index]');

      if (!element || !items || items.length < 2) {
        return;
      }

      const pitch = items[1].offsetLeft - items[0].offsetLeft;

      if (pitch <= 0) {
        return;
      }

      const first = Number(items[0].dataset.index);
      const seen = first + (element.scrollLeft + element.clientWidth / 2 - items[0].offsetLeft) / pitch;
      const next = Math.min(Math.max(Math.round(seen), 0), last);

      if (Math.abs(next - centre) > WINDOW_RADIUS / 3) {
        setScrolled({ anchor: currentIndex, centre: next });
      }
    });
  };

  const spacer = (count: number, key: string) =>
    count > 0 ? (
      <li
        key={key}
        className="cg-strip__spacer"
        aria-hidden="true"
        style={{ '--cg-strip-skip': count } as CSSProperties}
      />
    ) : null;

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

      <ul className="cg-strip__list" aria-label="Opciones de horario" ref={list} onScroll={onScroll}>
        {spacer(from, 'before')}
        {combinations.slice(from, to).map((combination, offset) => {
          const index = from + offset;
          const facts = toFacts(combination.sections);
          const saved = savedSignatures.has(
            combinationSignature(combination.sections.map((s) => s.offeringId)),
          );
          const exit = facts.exitMin === null ? '—' : formatMinutes(facts.exitMin);
          const free = formatFreeTime(facts.freeMinutesWeekly);
          const overlap = (combination.overlaps ?? []).length > 0;

          return (
            <li
              key={combination.id}
              data-index={index}
              aria-posinset={index + 1}
              aria-setsize={combinations.length}
            >
              <button
                ref={(element) => {
                  refs.current[index] = element;
                }}
                type="button"
                className={`cg-strip__item${index === currentIndex ? ' is-current' : ''}`}
                aria-current={index === currentIndex ? 'true' : undefined}
                aria-label={`Opción ${index + 1}, sales a las ${exit}, ${free}${overlap ? ', con empalme' : ''}${saved ? ', guardado' : ''}`}
                onClick={() => onSelect(index)}
              >
                <SchedulePreview sections={combination.sections} colors={colors} range={range} />
                <span className="cg-strip__label" aria-hidden="true">
                  <strong>Sales {exit}</strong>
                  <span>
                    {formatFreeAmount(facts.freeMinutesWeekly)}
                    {facts.freeMinutesWeekly > 0 && (
                      <>
                        {' '}
                        <span className="cg-strip__week">a la semana</span>
                      </>
                    )}
                    {saved && (
                      <span className="cg-strip__saved">
                        <BookmarkIcon filled />
                      </span>
                    )}
                  </span>
                  {overlap && <OverlapChip compact />}
                </span>
                {saved && <span className="cg-visually-hidden">Guardado</span>}
              </button>
            </li>
          );
        })}
        {spacer(combinations.length - to, 'after')}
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
