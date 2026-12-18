import { useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { SubjectSearchResult } from '@course-grid/shared';
import { filterSubjects } from '../lib/subject-search';
import './SubjectCombobox.css';

export interface SubjectComboboxProps {
  catalog: SubjectSearchResult[];
  approvedIds: ReadonlySet<string>;
  selectedIds: ReadonlySet<string>;
  onAdd: (subject: SubjectSearchResult) => void;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Live subject search following the WAI-ARIA combobox pattern with a list
 * popup: focus stays in the input and the highlighted option is exposed with
 * `aria-activedescendant`.
 */
export function SubjectCombobox({
  catalog,
  approvedIds,
  selectedIds,
  onAdd,
}: SubjectComboboxProps) {
  const base = useId();
  const listId = `${base}-list`;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const { results, hiddenApprovedCount } = useMemo(
    () => filterSubjects(catalog, query, { approvedIds, selectedIds }),
    [catalog, query, approvedIds, selectedIds],
  );

  const expanded = open && query.trim() !== '';
  const optionId = (index: number) => `${base}-option-${index}`;

  const summary =
    results.length === 0
      ? 'Sin resultados.'
      : plural(results.length, 'resultado.', 'resultados.');
  const hidden =
    hiddenApprovedCount > 0
      ? ` ${plural(hiddenApprovedCount, 'aprobada oculta', 'aprobadas ocultas')}.`
      : '';

  function choose(index: number): void {
    const subject = results[index];

    if (!subject || subject.inSelection) {
      return;
    }

    onAdd(subject);
    setQuery('');
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (results.length === 0) {
        return;
      }

      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) =>
        current === -1
          ? step === 1
            ? 0
            : results.length - 1
          : (current + step + results.length) % results.length,
      );
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="cg-combobox">
      <label htmlFor={`${base}-input`} className="cg-combobox__label">
        Agregar materia
      </label>
      <div className="cg-combobox__field">
        <svg className="cg-combobox__icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      <input
        id={`${base}-input`}
        className="cg-combobox__input"
        type="text"
        role="combobox"
        autoComplete="off"
        placeholder="Busca por nombre o clave"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        onFocus={() => setOpen(true)}
      />
      </div>

      {expanded && results.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Materias" className="cg-combobox__list">
          {results.map((subject, index) => (
            <li
              key={subject.subjectId}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              aria-disabled={subject.inSelection || undefined}
              className={`cg-combobox__option${index === active ? ' is-active' : ''}${
                subject.inSelection ? ' is-disabled' : ''
              }`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(index)}
            >
              <span className="cg-combobox__clave">{subject.clave}</span>
              <span className="cg-combobox__name">{subject.materia}</span>
              <span className="cg-combobox__meta">
                {subject.creditos !== null && `${subject.creditos} créditos · `}
                {plural(subject.profesores.length, 'profesor', 'profesores')}
              </span>
              {subject.inSelection && (
                <span className="cg-combobox__badge">En tu selección</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <p role="status" className="cg-visually-hidden">
        {expanded ? `${summary}${hidden}` : ''}
      </p>
      {expanded && hiddenApprovedCount > 0 && (
        <p className="cg-combobox__hint" aria-hidden="true">
          {plural(hiddenApprovedCount, 'aprobada oculta', 'aprobadas ocultas')}
        </p>
      )}
      {expanded && results.length === 0 && (
        <p className="cg-combobox__hint" aria-hidden="true">
          Sin resultados.
        </p>
      )}
    </div>
  );
}
