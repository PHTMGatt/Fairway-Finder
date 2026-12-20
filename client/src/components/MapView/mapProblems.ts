// Plain-words map problems for the Directions page, instead of Google's
// "didn't load Google Maps correctly ... see the JavaScript console".

export type MapProblem = 'map-unavailable' | 'route-failed';

export const MAP_PROBLEM_MESSAGES: Record<MapProblem, string> = {
  'map-unavailable':
    "The map can't be shown right now. That's a problem on our side, not with your addresses. You can still open this route in Google Maps.",
  'route-failed':
    "We couldn't get a driving route between those two places. Check both addresses (city and state help), then try again.",
};

/** Directions link that works with no API key, as the fallback when our map can't load. */
export const googleMapsDirectionsUrl = (origin: string, destination: string): string => {
  const params = new URLSearchParams({ api: '1', origin: origin.trim(), destination: destination.trim(), travelmode: 'driving' });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
};

type AuthFailureWindow = Window & { gm_authFailure?: () => void };
const listeners = new Set<() => void>();
let failed = false;

/**
 * Google calls window.gm_authFailure when the Maps key is refused (blocked API, wrong
 * website, billing). Subscribe to hear about it; late subscribers hear it at once.
 */
export const onMapsAuthFailure = (listener: () => void, target: AuthFailureWindow = window): (() => void) => {
  if (!target.gm_authFailure) {
    target.gm_authFailure = () => {
      failed = true;
      listeners.forEach((notify) => notify());
    };
  }
  listeners.add(listener);
  if (failed) listener();
  return () => listeners.delete(listener);
};

/** Test helper: forget a previous failure. */
export const resetMapsAuthFailure = () => {
  failed = false;
  listeners.clear();
};
