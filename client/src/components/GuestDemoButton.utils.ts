export const GUEST_DEMO_NOTE =
  'Your isolated demo data is automatically deleted after 24 hours.';

interface StartGuestSessionData {
  startGuestSession?: {
    token?: string | null;
  } | null;
}

export interface GuestDemoNavigation {
  destination: string;
  options: {
    replace: true;
    state?: unknown;
  };
}

export const extractGuestToken = (data: unknown): string | null => {
  if (!data || typeof data !== 'object') return null;
  const session = (data as StartGuestSessionData).startGuestSession;
  return typeof session?.token === 'string' && session.token.length > 0
    ? session.token
    : null;
};

export const getGuestDemoNavigation = (
  destination = '/saved-trips',
  state?: unknown
): GuestDemoNavigation => ({
  destination,
  options: {
    replace: true,
    ...(state === undefined ? {} : { state }),
  },
});

export interface StartGuestDeps {
  startGuestSession: () => Promise<{ data?: unknown }>;
  login: (token: string) => void;
  refreshAuth: () => void;
  navigate: (to: string, options: GuestDemoNavigation['options']) => void;
}

/** Creates the guest session, signs in with its token, then goes to the destination. */
export const startGuestAndGo = async (
  deps: StartGuestDeps,
  destination = '/saved-trips',
  state?: unknown
): Promise<void> => {
  const { data } = await deps.startGuestSession();
  const token = extractGuestToken(data);
  if (!token) throw new Error('Guest Demo did not return a session token.');
  deps.login(token);
  deps.refreshAuth();
  const next = getGuestDemoNavigation(destination, state);
  deps.navigate(next.destination, next.options);
};
