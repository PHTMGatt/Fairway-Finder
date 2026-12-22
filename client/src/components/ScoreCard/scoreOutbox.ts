// client/src/components/ScoreCard/scoreOutbox.ts
// Scores entered with no signal on the course stay on the phone and sync later.
//
// A score save is "set hole N for player P to S", so replaying it is safe and the newest entry
// for a hole wins. Kept when there is no signal, when the login ended (another device can end it) and
// when the server asks to slow down; a real refusal (not your trip, bad value) is shown as an error.

export interface PendingScore {
  tripId: string;
  player: string;
  hole: number;
  score: number;
  at: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const OUTBOX_KEY = 'ff-score-outbox';

const keyOf = (s: Pick<PendingScore, 'tripId' | 'player' | 'hole'>) => `${s.tripId}|${s.player}|${s.hole}`;

const isPending = (value: unknown): value is PendingScore => {
  const v = value as PendingScore;
  return (
    !!v &&
    typeof v.tripId === 'string' &&
    typeof v.player === 'string' &&
    Number.isInteger(v.hole) &&
    Number.isInteger(v.score) &&
    typeof v.at === 'number'
  );
};

export const readOutbox = (store: Store): PendingScore[] => {
  try {
    const parsed = JSON.parse(store.getItem(OUTBOX_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isPending) : [];
  } catch {
    return [];
  }
};

const writeOutbox = (store: Store, entries: PendingScore[]) => {
  try {
    if (entries.length) store.setItem(OUTBOX_KEY, JSON.stringify(entries));
    else store.removeItem(OUTBOX_KEY);
  } catch {
    // Storage full or blocked: nothing more we can do on this phone.
  }
};

/** Keeps the newest score per hole. */
export const queueScore = (store: Store, entry: PendingScore): PendingScore[] => {
  const next = readOutbox(store).filter((e) => keyOf(e) !== keyOf(entry));
  next.push(entry);
  writeOutbox(store, next);
  return next;
};

/** Drops a queued score once the server has the same or a newer value. */
export const clearScore = (store: Store, entry: Pick<PendingScore, 'tripId' | 'player' | 'hole'>) =>
  writeOutbox(store, readOutbox(store).filter((e) => keyOf(e) !== keyOf(entry)));

export const pendingForTrip = (store: Store, tripId: string) =>
  readOutbox(store).filter((e) => e.tripId === tripId);

/** True when the request never got an answer (no signal), not when the server said no. */
export const isNetworkFailure = (error: unknown): boolean => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const e = error as { networkError?: unknown; graphQLErrors?: unknown[]; name?: string; message?: string };
  if (!e) return false;
  if (e.graphQLErrors && e.graphQLErrors.length > 0) return false;
  const network = (e.networkError ?? (e.name === 'TypeError' ? e : null)) as { statusCode?: number; message?: string } | null;
  if (!network) return false;
  // A status code means the server answered; only 5xx gateway errors count as "no signal".
  return network.statusCode === undefined || network.statusCode >= 502;
};

/** True when the same score can still be saved later: no signal, logged out, or too many requests. */
export const canSendLater = (error: unknown): boolean => {
  if (isNetworkFailure(error)) return true;
  const e = error as { networkError?: { statusCode?: number } | null; graphQLErrors?: { extensions?: { code?: unknown } }[] } | null;
  return (
    e?.networkError?.statusCode === 429 ||
    (e?.graphQLErrors ?? []).some(({ extensions }) => extensions?.code === 'UNAUTHENTICATED' || extensions?.code === 'RATE_LIMITED')
  );
};

/**
 * Sends a trip's queued scores in order. Stops at the first one that has to wait (see canSendLater) and
 * drops entries the server refused for good. Returns how many are still waiting.
 */
export const drainTrip = async (
  store: Store,
  tripId: string,
  send: (entry: PendingScore) => Promise<unknown>
): Promise<number> => {
  for (const entry of pendingForTrip(store, tripId).sort((a, b) => a.at - b.at)) {
    try {
      await send(entry);
      clearScore(store, entry);
    } catch (error) {
      if (canSendLater(error)) break;
      clearScore(store, entry);
    }
  }
  return pendingForTrip(store, tripId).length;
};

/** The players with this phone's unsent scores laid over the server's. */
export const withPending = <P extends { name: string; score: Record<string, number> | null; total: number }>(
  players: P[],
  pending: PendingScore[],
  holes: number[]
): P[] => {
  if (!pending.length) return players;
  return players.map((p) => {
    const mine = pending.filter((e) => e.player === p.name);
    if (!mine.length) return p;
    const score = { ...(p.score ?? {}) };
    for (const e of mine) score[`H${e.hole}`] = e.score;
    return { ...p, score, total: holes.reduce((sum, h) => sum + (score[`H${h}`] ?? 0), 0) };
  });
};
