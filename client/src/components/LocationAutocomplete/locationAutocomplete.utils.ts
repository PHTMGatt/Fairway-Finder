// Pure helpers for LocationAutocomplete, kept out of the component so they can be tested without a DOM.

export interface LocationSuggestion {
  label: string;
  value: string;
}

export const MIN_QUERY_LENGTH = 2;
export const MAX_SUGGESTIONS = 4;

/** What the menu under the box shows: suggestions, a plain "nothing found", a plain failure, or nothing. */
export type MenuStatus = 'hidden' | 'results' | 'empty' | 'error';

export const menuStatus = ({
  query,
  suggestions,
  failed,
  searched,
}: {
  query: string;
  suggestions: LocationSuggestion[];
  failed: boolean;
  searched: boolean;
}): MenuStatus => {
  if (query.trim().length < MIN_QUERY_LENGTH || !searched) return 'hidden';
  if (failed) return 'error';
  return suggestions.length > 0 ? 'results' : 'empty';
};

export const MENU_MESSAGES: Record<'empty' | 'error', string> = {
  empty: 'No matching US cities. Check the spelling, or type "City, ST".',
  error: 'City suggestions are unavailable right now. You can still type the city and search.',
};

/** Arrow keys wrap around the list; -1 means nothing is highlighted. */
export const nextActiveIndex = (key: string, current: number, count: number): number => {
  if (count <= 0) return -1;
  if (key === 'ArrowDown') return current >= count - 1 ? 0 : current + 1;
  if (key === 'ArrowUp') return current <= 0 ? count - 1 : current - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return current;
};

/** Keep only well-formed suggestions from the server, at most MAX_SUGGESTIONS. */
export const parseSuggestions = (data: unknown): LocationSuggestion[] =>
  (Array.isArray(data) ? data : [])
    .filter(
      (item): item is LocationSuggestion =>
        Boolean(item) &&
        typeof (item as LocationSuggestion).label === 'string' &&
        typeof (item as LocationSuggestion).value === 'string'
    )
    .slice(0, MAX_SUGGESTIONS);
