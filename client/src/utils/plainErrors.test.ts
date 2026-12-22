import { ApolloClient, ApolloLink, createHttpLink, InMemoryCache } from '@apollo/client/core';
import { describe, expect, it } from 'vitest';
import { isNetworkFailure } from '../components/ScoreCard/scoreOutbox';
import { START_GUEST_SESSION } from './mutations';
import { createPlainErrorsLink, NO_CONNECTION, SERVER_DOWN } from './plainErrors';

/** Presses the guest button against a server that answers like this; returns the error shown. */
const startGuest = async (answer: () => Response): Promise<Error> => {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.from([createPlainErrorsLink(), createHttpLink({ uri: 'http://api.test/graphql', fetch: async () => answer() })]),
  });
  return client.mutate({ mutation: START_GUEST_SESSION }).then(
    () => { throw new Error('expected a failure'); },
    (error: Error) => error
  );
};
const json = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status });

describe('errors people can act on', () => {
  // Bryen 2026-12-22: pressing the guest button said "Response not successful: Received status code 500".
  it('says the server is not answering, for an empty 500 and for a proxy error page', async () => {
    expect((await startGuest(() => new Response('', { status: 500 }))).message).toBe(SERVER_DOWN);
    expect((await startGuest(() => new Response('<html>Bad gateway</html>', { status: 502 }))).message).toBe(SERVER_DOWN);
  });

  it('says there is no connection when nothing answers', async () => {
    const error = await startGuest(() => { throw new TypeError('Failed to fetch'); });
    expect(error.message).toBe(NO_CONNECTION);
  });

  it("keeps the server's own words", async () => {
    expect((await startGuest(json(200, { errors: [{ message: 'Too many attempts, please try again later.' }] }))).message).toBe('Too many attempts, please try again later.');
    expect((await startGuest(json(429, { error: 'Too many requests, please try again later.' }))).message).toBe('Too many requests, please try again later.');
  });

  it('still lets the scorecard tell "no signal" from "the server said no"', async () => {
    expect(isNetworkFailure(await startGuest(() => { throw new TypeError('Failed to fetch'); }))).toBe(true);
    expect(isNetworkFailure(await startGuest(() => new Response('', { status: 503 })))).toBe(true);
    expect(isNetworkFailure(await startGuest(() => new Response('', { status: 500 })))).toBe(false);
  });
});
