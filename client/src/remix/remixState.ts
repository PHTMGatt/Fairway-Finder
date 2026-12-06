// Sample-branch only: the GO CRAZY scorecard look, element by element, so Bryen can switch each one between
// today's look (off) and the new one (on). State lives on <html> as data-remix-<id> attributes, so
// the CSS needs no React. ?remix=card,strip (or ?remix=none) sets it; it is kept for the tab.

export const REMIX_ELEMENTS = [
  { id: 'card', name: 'Card stock', detail: 'The scorecard as a light printed card' },
  { id: 'sign', name: 'Hole sign', detail: 'A giant hole number' },
  { id: 'strip', name: 'Out / In strip', detail: 'Holes 1-9 and 10-18 as a ruled card row' },
  { id: 'score', name: 'Score controls', detail: 'Bigger steppers and numbers' },
  { id: 'type', name: 'Display type', detail: 'Big Shoulders for the title, hole and scores' },
] as const;

export type RemixId = (typeof REMIX_ELEMENTS)[number]['id'];
export type RemixState = Record<RemixId, boolean>;

const KEY = 'ff-remix';
const ALL = REMIX_ELEMENTS.map((element) => element.id);

export const parseRemix = (value: string | null): RemixState | null => {
  if (value === null) return null;
  const picked = new Set(value.split(',').map((part) => part.trim()));
  if (picked.has('all')) ALL.forEach((id) => picked.add(id));
  return Object.fromEntries(ALL.map((id) => [id, picked.has(id)])) as RemixState;
};

export const formatRemix = (state: RemixState): string => {
  const on = ALL.filter((id) => state[id]);
  return on.length ? on.join(',') : 'none';
};

export const readRemix = (): RemixState => {
  const fromUrl = parseRemix(new URLSearchParams(window.location.search).get('remix'));
  if (fromUrl) return fromUrl;
  const saved = parseRemix(window.sessionStorage.getItem(KEY));
  // The sample opens with every new element on.
  return saved ?? (Object.fromEntries(ALL.map((id) => [id, true])) as RemixState);
};

export const applyRemix = (state: RemixState) => {
  const root = document.documentElement;
  ALL.forEach((id) => {
    if (state[id]) root.setAttribute(`data-remix-${id}`, '');
    else root.removeAttribute(`data-remix-${id}`);
  });
  window.sessionStorage.setItem(KEY, formatRemix(state));
  (window as unknown as { __remix?: string }).__remix = formatRemix(state);
};
