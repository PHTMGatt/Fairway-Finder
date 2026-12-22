import React, { KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import {
  LocationSuggestion,
  MENU_MESSAGES,
  MIN_QUERY_LENGTH,
  menuStatus,
  nextActiveIndex,
  parseSuggestions,
} from './locationAutocomplete.utils';
import './LocationAutocomplete.css';

interface LocationAutocompleteProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** Called when a suggestion is picked (tap, click or Enter), after onChange. */
  onSelect?: (value: string) => void;
  placeholder?: string;
  inputClassName?: string;
  disabled?: boolean;
  ariaLabel?: string;
  describedBy?: string;
}

/**
 * City type-ahead (ARIA 1.2 combobox + listbox). Suggestions come from the server's
 * /api/locations/suggest (Open-Meteo geocoding, free, no key). The browser's own
 * autofill is off so it never covers this list.
 */
const LocationAutocomplete: React.FC<LocationAutocompleteProps> = ({
  id,
  value,
  onChange,
  onSelect,
  placeholder,
  inputClassName,
  disabled = false,
  ariaLabel,
  describedBy,
}) => {
  const listId = `${useId()}-cities`;
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [failed, setFailed] = useState(false);
  const [searched, setSearched] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Set by Escape or by picking a suggestion; cleared when the user types again. Late fetch results must not reopen the menu.
  const dismissedRef = useRef(false);
  const canOpen = () => !dismissedRef.current && document.activeElement === inputRef.current;

  useEffect(() => {
    const query = value.trim();
    if (query.length < MIN_QUERY_LENGTH || disabled) {
      setSuggestions([]);
      setSearched(false);
      setFailed(false);
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/locations/suggest?q=${encodeURIComponent(query)}`);
        if (!response.ok) throw new Error(`suggest ${response.status}`);
        const next = parseSuggestions(await response.json());
        if (cancelled) return;
        setSuggestions(next);
        setFailed(false);
      } catch {
        if (cancelled) return;
        setSuggestions([]);
        setFailed(true);
      }
      setSearched(true);
      setActiveIndex(-1);
      setOpen(canOpen());
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [value, disabled]);

  // Close the list for good when the surrounding form is submitted (Enter, or a tap on its button):
  // the results appear below and must not sit under an open list. Typing again reopens it.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const dismiss = () => {
      dismissedRef.current = true;
      setOpen(false);
      setActiveIndex(-1);
    };
    form.addEventListener('submit', dismiss);
    return () => form.removeEventListener('submit', dismiss);
  }, []);

  const status = menuStatus({ query: value, suggestions, failed, searched });
  const showMenu = open && status !== 'hidden';
  const showList = showMenu && status === 'results';
  const optionId = (index: number) => `${listId}-${index}`;

  const selectSuggestion = (suggestion: LocationSuggestion) => {
    // The new value triggers another suggestion fetch; it must not reopen the menu.
    dismissedRef.current = true;
    onChange(suggestion.value);
    setSuggestions([]);
    setOpen(false);
    setActiveIndex(-1);
    onSelect?.(suggestion.value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      dismissedRef.current = true;
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === 'ArrowDown' && !open && status === 'results') {
      event.preventDefault();
      dismissedRef.current = false;
      setOpen(true);
      setActiveIndex(0);
      return;
    }
    if (!showList) return;

    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      setActiveIndex((current) => nextActiveIndex(event.key, current, suggestions.length));
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      selectSuggestion(suggestions[activeIndex]);
    }
  };

  return (
    <div className={`location-autocomplete${showMenu ? ' is-open' : ''}`}>
      <input
        ref={inputRef}
        id={id}
        className={inputClassName}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        aria-describedby={describedBy}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="search"
        // With an id, a <label> names the input; the placeholder must not override it.
        aria-label={ariaLabel ?? (id ? undefined : placeholder)}
        onChange={(event) => {
          dismissedRef.current = false;
          onChange(event.target.value);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => !dismissedRef.current && status !== 'hidden' && setOpen(true)}
        // The note sits above the button; closing it on blur would move the button mid-tap.
        onBlur={() => showList && window.setTimeout(() => setOpen(false), 120)}
      />

      <ul id={listId} className="location-autocomplete__menu" role="listbox" hidden={!showList}>
        {showList &&
          suggestions.map((suggestion, index) => (
            <li
              key={`${suggestion.value}-${index}`}
              id={optionId(index)}
              className={`location-autocomplete__option${index === activeIndex ? ' active' : ''}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectSuggestion(suggestion)}
            >
              <span className="location-autocomplete__pin" aria-hidden="true">📍</span>
              <span>{suggestion.label}</span>
            </li>
          ))}
      </ul>

      {showMenu && (status === 'empty' || status === 'error') && (
        <p className="location-autocomplete__menu location-autocomplete__note" role="status">
          {MENU_MESSAGES[status]}
        </p>
      )}
    </div>
  );
};

export default LocationAutocomplete;
