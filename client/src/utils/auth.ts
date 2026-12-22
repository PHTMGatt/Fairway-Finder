// client/src/utils/auth.ts
// The login itself is a cookie this code can't read (see server/src/utils/session.ts). Kept here is
// only what the screens need: whose login it is, if it's a guest, and when it ends.
import { OUTBOX_KEY } from '../components/ScoreCard/scoreOutbox';
import { TRIP_COPY_KEY } from './tripCopy';

export interface SessionInfo {
  isGuest: boolean;
  expiresAt: Date | null;
}

export type ExpiredSessionReason = 'expired' | 'guest_expired';

interface StoredSession {
  userId: string;
  isGuest: boolean;
  expiresAt: string;
}

const SESSION_KEY = 'ff-session';
// Whose rounds are kept on this phone; stays after a log out, so their unsent scores can still go up.
const LAST_USER_KEY = 'ff-last-user';
const PENDING_LOGOUT_KEY = 'ff-pending-logout';
// Until December 2026 the login was a token stored here.
const OLD_TOKEN_KEY = 'id_token';

/** The session in a login answer ({ expiresAt, profile }), or null. */
export const readSession = (answer: unknown): StoredSession | null => {
  const { expiresAt, profile } = (answer ?? {}) as { expiresAt?: unknown; profile?: { _id?: unknown; isGuest?: unknown } | null };
  if (typeof expiresAt !== 'string' || Number.isNaN(Date.parse(expiresAt)) || typeof profile?._id !== 'string') return null;
  return { userId: profile._id, isGuest: profile.isGuest === true, expiresAt };
};

/** Who a token from before December 2026 belonged to. Only read, never trusted. */
const ownerOf = (token: string): string | null => {
  try {
    const payload = JSON.parse(atob((token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/'))) as { data?: { _id?: unknown; isGuest?: unknown } };
    return typeof payload.data?._id === 'string' && !payload.data.isGuest ? payload.data._id : null;
  } catch {
    return null;
  }
};

let ending: Promise<void> = Promise.resolve();

/** Asks the server to clear the cookie. With no signal it is asked again next time. */
const endServerSession = async () => {
  localStorage.setItem(PENDING_LOGOUT_KEY, '1');
  try {
    const response = await fetch('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      signal: AbortSignal.timeout(5000), // the next login waits for this
      body: JSON.stringify({ query: 'mutation Logout { logout }' }),
    });
    if (response.ok) localStorage.removeItem(PENDING_LOGOUT_KEY);
  } catch {
    // finishLogout() tries again.
  }
};

const Auth = {
  /** Remembers a finished login. False when the answer holds none. */
  login(answer: unknown): boolean {
    const session = readSession(answer);
    if (!session) return false;
    // Someone else on this phone: they don't get to see the last person's rounds. A guest is most often
    // the same person, so unsent scores wait for their owner.
    const last = localStorage.getItem(LAST_USER_KEY);
    if (last !== session.userId) localStorage.removeItem(TRIP_COPY_KEY);
    if (!session.isGuest) {
      if (last && last !== session.userId) localStorage.removeItem(OUTBOX_KEY);
      localStorage.setItem(LAST_USER_KEY, session.userId);
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.removeItem(PENDING_LOGOUT_KEY);
    return true;
  },

  /** Signs out here, and drops the rounds kept for offline use so the next person can't open them. */
  logout(): void {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TRIP_COPY_KEY);
    ending = endServerSession();
  },

  /** Resolves once no log out is on its way any more. */
  logoutSettled: (): Promise<void> => ending,

  /** Removes every trace of the last person from this phone, unsent scores included. */
  forgetRounds(): void {
    for (const key of [TRIP_COPY_KEY, OUTBOX_KEY, LAST_USER_KEY]) localStorage.removeItem(key);
  },

  /** On start: ends a log out that had no signal, and removes the old kind of token. */
  finishLogout(): void {
    const old = localStorage.getItem(OLD_TOKEN_KEY);
    const owner = old && ownerOf(old);
    if (owner && !localStorage.getItem(LAST_USER_KEY)) localStorage.setItem(LAST_USER_KEY, owner);
    localStorage.removeItem(OLD_TOKEN_KEY);
    if (localStorage.getItem(PENDING_LOGOUT_KEY)) ending = endServerSession();
  },

  getSessionInfo(): SessionInfo | null {
    try {
      const stored = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as StoredSession | null;
      const expiresAt = new Date(stored?.expiresAt ?? NaN);
      return stored && !Number.isNaN(expiresAt.getTime()) ? { isGuest: stored.isGuest === true, expiresAt } : null;
    } catch {
      return null;
    }
  },

  getExpiredReason(): ExpiredSessionReason {
    return Auth.getSessionInfo()?.isGuest ? 'guest_expired' : 'expired';
  },

  loggedIn(): boolean {
    return (Auth.getSessionInfo()?.expiresAt?.getTime() ?? 0) > Date.now();
  },
};

export default Auth;
