// client/src/utils/pageTitle.ts
// One browser-tab title per route, built from the nav labels so a rename happens in one place.

import { getHeaderNavigation } from '../components/Header/headerNavigation';

export const APP_NAME = 'Fairway Finder';

// Routes that have no nav item of their own.
// Routes whose tab title differs from their nav label ('/me' is "Home" in the signed-in nav, but
// the tab should say which page it is).
const EXTRA_LABELS: Record<string, string> = {
  '/forgot-password': 'Reset password',
  '/me': 'Account',
  '/privacy': 'Privacy',
};

const navLabel = (path: string): string | undefined =>
  [...getHeaderNavigation(true), ...getHeaderNavigation(false)].find((item) => item.path === path)
    ?.label;

export const pageTitle = (pathname: string): string => {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '/') return APP_NAME;
  // A single trip page belongs to the same section as the saved list (see isNavActive).
  const label = path.startsWith('/trip/') ? navLabel('/saved-trips') : EXTRA_LABELS[path] ?? navLabel(path);
  return `${label ?? 'Page not found'} · ${APP_NAME}`;
};
