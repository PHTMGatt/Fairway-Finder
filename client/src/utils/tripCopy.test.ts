import { ApolloLink, execute, gql, Observable, toPromise } from '@apollo/client';
import { describe, expect, it } from 'vitest';
import { createTripCopyLink, savedTrip, TRIP_COPY_KEY } from './tripCopy';

const TRIP = gql`query Trip($id: ID!) { trip(id: $id) { _id name players { name total } } }`;
const SCORE = gql`mutation UpdateScore($tripId: ID!) { updateScore(tripId: $tripId) { _id players { name total } } }`;
const DELETE = gql`mutation DeleteTrip($tripId: ID!) { deleteTrip(tripId: $tripId) { _id } }`;

const round = (id: string, total = 72) => ({ _id: id, name: `Round ${id}`, players: [{ name: 'Alex', total }] });

const setup = () => {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  let answer: Record<string, unknown> | Error = {};
  const network = new ApolloLink(
    () =>
      new Observable((observer) => {
        if (answer instanceof Error) return observer.error(answer);
        observer.next({ data: answer });
        observer.complete();
      })
  );
  const link = createTripCopyLink(store).concat(network);
  const send = (query: typeof TRIP, variables: Record<string, unknown>, next: typeof answer) => {
    answer = next;
    return toPromise(execute(link, { query, variables }));
  };
  return { send, store, values };
};
const noSignal = () => new TypeError('Failed to fetch');

describe('rounds kept on the phone', () => {
  it('opens a round seen before when there is no signal', async () => {
    const { send } = setup();
    await send(TRIP, { id: 'a' }, { trip: round('a') });
    expect(await send(TRIP, { id: 'a' }, noSignal())).toEqual({ data: { trip: round('a') } });
  });

  it('has the newest scores, not the ones from when the round was opened', async () => {
    const { send, store } = setup();
    await send(TRIP, { id: 'a' }, { trip: round('a', 70) });
    await send(SCORE, { tripId: 'a' }, { updateScore: { _id: 'a', players: [{ name: 'Alex', total: 74 }] } });
    expect(savedTrip(store, 'a')).toEqual(round('a', 74));
  });

  it('still fails for a round never opened here, and for a real server refusal', async () => {
    const { send } = setup();
    await send(TRIP, { id: 'a' }, { trip: round('a') });
    await expect(send(TRIP, { id: 'b' }, noSignal())).rejects.toThrow('Failed to fetch');
    const refused = Object.assign(new Error('Unauthorized'), { networkError: { statusCode: 401 } });
    await expect(send(TRIP, { id: 'a' }, refused)).rejects.toThrow('Unauthorized');
  });

  it('forgets a deleted round and one that no longer exists', async () => {
    const { send, values } = setup();
    await send(TRIP, { id: 'a' }, { trip: round('a') });
    await send(TRIP, { id: 'b' }, { trip: round('b') });
    await send(DELETE, { tripId: 'a' }, { deleteTrip: { _id: 'a' } });
    await send(TRIP, { id: 'b' }, { trip: null });
    expect(values.has(TRIP_COPY_KEY)).toBe(false);
  });

  it('keeps only the last five rounds', async () => {
    const { send, store } = setup();
    for (const id of ['1', '2', '3', '4', '5', '6']) await send(TRIP, { id }, { trip: round(id) });
    expect(savedTrip(store, '1')).toBeUndefined();
    expect(savedTrip(store, '6')).toEqual(round('6'));
  });
});
