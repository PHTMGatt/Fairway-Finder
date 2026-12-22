import { describe, expect, it } from 'vitest';
import GuestDemoButton from './GuestDemoButton';
import {
  extractGuestToken,
  firstTripId,
  GUEST_DEMO_NOTE,
  getGuestDemoNavigation,
  startGuestAndGo,
} from './GuestDemoButton.utils';

describe('Guest Demo control', () => {
  it('provides the shared Guest Demo component and explains isolated 24-hour data', () => {
    expect(GuestDemoButton).toBeTypeOf('function');
    expect(GUEST_DEMO_NOTE).toBe(
      'Your isolated demo data is automatically deleted after 24 hours.'
    );
  });

  it('extracts the guest token from the GraphQL response', () => {
    expect(extractGuestToken({ startGuestSession: { token: 'guest-token' } })).toBe('guest-token');
    expect(extractGuestToken({})).toBeNull();
  });

  it('lands a new demo session on seeded My Trips and preserves explicit destinations', () => {
    expect(getGuestDemoNavigation()).toEqual({
      destination: '/saved-trips',
      options: { replace: true },
    });

    const courseState = { city: 'Gaylord, MI', course: { name: 'Treetops' } };
    expect(getGuestDemoNavigation('/plan-trip', courseState)).toEqual({
      destination: '/plan-trip',
      options: { replace: true, state: courseState },
    });
  });
});

describe('starting a guest session', () => {
  it('creates the session, signs in with its token, then opens the destination', async () => {
    const calls: string[] = [];
    let session: string | null = null;
    await startGuestAndGo(
      {
        startGuestSession: async () => {
          calls.push('mutation');
          return { data: { startGuestSession: { token: 'guest-token' } } };
        },
        login: (token) => {
          session = token;
          calls.push('login');
        },
        refreshAuth: () => calls.push('refresh'),
        navigate: (to) => calls.push(`go ${to}`),
      },
      '/courses'
    );
    expect(session).toBe('guest-token');
    expect(calls).toEqual(['mutation', 'login', 'refresh', 'go /courses']);
  });

  it('does not navigate when no session comes back', async () => {
    const gone: string[] = [];
    await expect(
      startGuestAndGo({
        startGuestSession: async () => ({ data: {} }),
        login: () => gone.push('login'),
        refreshAuth: () => gone.push('refresh'),
        navigate: () => gone.push('navigate'),
      })
    ).rejects.toThrow('session token');
    expect(gone).toEqual([]);
  });
});

describe('sample round opens directly', () => {
  const deps = (findRound?: () => Promise<string | null>) => {
    const calls: string[] = [];
    return {
      calls,
      deps: {
        startGuestSession: async () => ({ data: { startGuestSession: { token: 't' } } }),
        login: () => undefined,
        refreshAuth: () => undefined,
        navigate: (to: string) => calls.push(to),
        findRound,
      },
    };
  };

  it('goes straight to the round when one is found', async () => {
    const { calls, deps: d } = deps(async () => 'abc123');
    await startGuestAndGo(d, '/saved-trips');
    expect(calls).toEqual(['/trip/abc123']);
  });

  it('falls back to My Rounds when the lookup fails or finds nothing', async () => {
    const failed = deps(async () => {
      throw new Error('offline');
    });
    await startGuestAndGo(failed.deps, '/saved-trips');
    const empty = deps(async () => null);
    await startGuestAndGo(empty.deps, '/saved-trips');
    expect([...failed.calls, ...empty.calls]).toEqual(['/saved-trips', '/saved-trips']);
  });

  it('reads the first trip id from the guest trips query', () => {
    expect(firstTripId({ me: { trips: [{ _id: 'x1' }, { _id: 'x2' }] } })).toBe('x1');
    expect(firstTripId({ me: { trips: [] } })).toBeNull();
    expect(firstTripId(null)).toBeNull();
  });
});
