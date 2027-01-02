import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Option } from '@portable-forms/core';

/** The options whose text holds the typed letters, in any case. No letters list them all. */
function matching(options: readonly Option[], query: string): Option[] {
  const q = query.trim().toLowerCase();
  return q === '' ? [...options] : options.filter((o) => o.label.toLowerCase().includes(q));
}

/**
 * A dropdown with a search box, as an editable combobox with a list (ARIA 1.2). Typing narrows the list, the arrow keys move, Enter
 * chooses, Escape closes and puts back the text of the choice. Enter never sends the form (F-INP-05).
 */
export function Dropdown(props: {
  id: string;
  options: readonly Option[];
  /** The value of the chosen option, or nothing. */
  value: string | undefined;
  describedBy: string | undefined;
  invalid: boolean;
  onChoose: (value: string) => void;
  /** Which options a typed text finds. The default is the options whose text holds the letters. The country field searches by name, short name and calling code. */
  search?: (query: string) => readonly Option[];
  /** The autocomplete token of the box. Off by default. */
  autoComplete?: string;
  /** A short form of the choice, shown while nobody types, where the box is narrow. The box itself keeps the whole text. */
  short?: string | undefined;
}): ReactNode {
  const listId = `${useId()}-list`;
  const chosen = props.options.find((o) => o.value === props.value);
  // While a person types, `query` is what is in the box. Otherwise the box shows the chosen option.
  const [query, setQuery] = useState<string>();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const shown = props.search ? [...props.search(query ?? '')] : matching(props.options, query ?? '');
  const current = active < shown.length ? active : -1;
  const optionId = (o: Option): string => `${props.id}-o-${o.id}`;

  const close = (): void => {
    setOpen(false);
    setQuery(undefined);
  };
  const choose = (o: Option): void => {
    props.onChoose(o.value);
    close();
  };
  const keys = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(0);
        return;
      }
      const last = shown.length - 1;
      if (event.key === 'ArrowDown') setActive(current >= last ? 0 : current + 1);
      else setActive(current <= 0 ? last : current - 1);
    } else if (event.key === 'Enter') {
      // The form must not be sent while the list is being used.
      event.preventDefault();
      // With no option lit, a single match is the one meant.
      const pick = current >= 0 ? shown[current] : shown.length === 1 ? shown[0] : undefined;
      if (open && pick) choose(pick);
      else if (!open) setOpen(true);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setActive(Math.max(shown.length - 1, 0));
    }
  };

  const activeOption = open ? shown[current] : undefined;
  return (
    <div className={props.short === undefined ? 'dropdown' : 'dropdown brief'}>
      <input
        id={props.id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? optionId(activeOption) : undefined}
        aria-invalid={props.invalid ? true : undefined}
        aria-describedby={props.describedBy}
        autoComplete={props.autoComplete ?? 'off'}
        value={query ?? chosen?.label ?? ''}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        // The whole text is selected, so the first letter typed starts a new search.
        onFocus={(e) => e.target.select()}
        onClick={() => setOpen(true)}
        onBlur={close}
        onKeyDown={keys}
      />
      {props.short === undefined ? null : (
        <span className="dropdown-short" aria-hidden="true">
          {props.short}
        </span>
      )}
      <svg className="field-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M6 9.5l6 6 6-6" />
      </svg>
      {open ? (
        <ul id={listId} role="listbox" aria-label="Options" className="dropdown-list">
          {shown.length === 0 ? (
            <li role="presentation" className="none">
              No option matches
            </li>
          ) : (
            shown.map((o, i) => (
              // The pointer must not take the focus from the box, or the list would close before the click.
              <li key={o.id} id={optionId(o)} role="option" aria-selected={i === current} className={i === current ? 'active' : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)}>
                {o.label}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
