import { describe, expect, it } from 'vitest';
import {
  canSendLater,
  drainTrip,
  isNetworkFailure,
  OUTBOX_KEY,
  pendingForTrip,
  queueScore,
  readOutbox,
  withPending,
} from './scoreOutbox';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

const entry = (hole: number, score: number, at = hole) => ({ tripId: 't1', player: 'Bryen', hole, score, at });
const noSignal = Object.assign(new Error('Failed to fetch'), { networkError: new TypeError('Failed to fetch') });
const refused = Object.assign(new Error('Not your trip'), { graphQLErrors: [{ message: 'Not your trip' }] });

describe('scores saved on the phone without signal', () => {
  it('keeps only the newest score per hole', () => {
    const store = memory();
    queueScore(store, entry(3, 5, 1));
    queueScore(store, entry(3, 4, 2));
    queueScore(store, entry(4, 6, 3));
    expect(pendingForTrip(store, 't1').map((e) => [e.hole, e.score])).toEqual([
      [3, 4],
      [4, 6],
    ]);
  });

  it('shows unsent scores over the server ones, with the total updated', () => {
    const players = [{ name: 'Bryen', score: { H1: 4, H2: 5 }, total: 9 }];
    const [me] = withPending(players, [entry(2, 3), entry(3, 6)], [1, 2, 3]);
    expect(me.score).toEqual({ H1: 4, H2: 3, H3: 6 });
    expect(me.total).toBe(13);
  });

  it('sends waiting scores in order and clears each one that lands', async () => {
    const store = memory();
    queueScore(store, entry(2, 5, 2));
    queueScore(store, entry(1, 4, 1));
    const sent: number[] = [];
    const left = await drainTrip(store, 't1', async (e) => void sent.push(e.hole));
    expect(sent).toEqual([1, 2]);
    expect(left).toBe(0);
    expect(store.getItem(OUTBOX_KEY)).toBeNull();
  });

  it('stops while there is still no signal and keeps the rest', async () => {
    const store = memory();
    queueScore(store, entry(1, 4, 1));
    queueScore(store, entry(2, 5, 2));
    const left = await drainTrip(store, 't1', async () => {
      throw noSignal;
    });
    expect(left).toBe(2);
  });

  it('drops a score the server refuses for good', async () => {
    const store = memory();
    queueScore(store, entry(1, 4));
    expect(
      await drainTrip(store, 't1', async () => {
        throw refused;
      })
    ).toBe(0);
  });

  it('keeps every score when the login ended or the server asks to slow down', async () => {
    const answers = [
      { graphQLErrors: [{ message: 'You were signed out.', extensions: { code: 'UNAUTHENTICATED' } }] },
      { graphQLErrors: [{ message: 'Too many attempts', extensions: { code: 'RATE_LIMITED' } }] },
      { networkError: { statusCode: 429 } },
    ];
    for (const answer of answers) {
      const store = memory();
      queueScore(store, entry(1, 4, 1));
      queueScore(store, entry(2, 5, 2));
      const left = await drainTrip(store, 't1', async () => {
        throw Object.assign(new Error('no'), answer);
      });
      expect(left).toBe(2);
    }
    expect(canSendLater(refused)).toBe(false);
  });

  it('tells no signal apart from a server refusal', () => {
    expect(isNetworkFailure(noSignal)).toBe(true);
    expect(isNetworkFailure(refused)).toBe(false);
    expect(isNetworkFailure({ networkError: { statusCode: 400 } })).toBe(false);
    expect(isNetworkFailure({ networkError: { statusCode: 503 } })).toBe(true);
  });

  it('ignores a damaged outbox instead of crashing the scorecard', () => {
    const store = memory();
    store.setItem(OUTBOX_KEY, '{not json');
    expect(readOutbox(store)).toEqual([]);
  });
});
