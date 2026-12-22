// server/test/hostile-requests.test.mjs: the real server process answers malformed requests cleanly.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { SERVER_DIR, TEST_JWT_SECRET } from './helpers.mjs';

const PORT = '4593';
const BASE = `http://127.0.0.1:${PORT}`;
let mongo, server;
const get = (path) => fetch(BASE + path, { signal: AbortSignal.timeout(5000) });

before(async () => {
  mongo = await MongoMemoryServer.create();
  server = spawn(process.execPath, ['dist/server.js'], {
    cwd: SERVER_DIR,
    stdio: 'ignore',
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      NODE_ENV: 'test',
      PORT,
      MONGODB_URI: `${mongo.getUri()}ff_hostile`,
      JWT_SECRET_KEY: TEST_JWT_SECRET,
      // Empty, so a developer's own server/.env can't leak real keys into a test run.
      PLACES_API_KEY: '',
      GOLF_API_KEY: '',
      GMAIL_USER: '',
      GMAIL_APP_PASSWORD: '',
    },
  });
  for (let tries = 0; tries < 100; tries += 1) {
    if (await get('/health').then((r) => r.ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('The server did not start');
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  await mongo?.stop();
});

test('a repeated or nested query parameter is a 400 and the server stays up', async () => {
  for (const path of [
    '/api/locations/suggest?q=ab&q=cd',
    '/api/map/directions?origin=a&origin=b&destination=c',
    '/api/map/places?type=golf_course&city=a&city=b',
    '/api/map/places?type=golf_course&location=1,2&location=3,4',
    '/api/weather?city=a&city=b',
    '/api/weather?lat=1&lng=2&name[x]=a',
    '/api/courses?city=a&city=b',
    '/api/golf/search?search_query=a&search_query=b',
  ]) {
    const response = await get(path);
    assert.equal(response.status, 400, path);
    assert.equal(response.headers.get('cache-control'), 'no-store', path);
    assert.ok((await response.json()).error, path);
  }
  assert.equal((await get('/health')).status, 200);
});

test('over-long map lookups are refused before any provider is asked', async () => {
  const long = 'x'.repeat(201);
  assert.equal((await get(`/api/map/directions?origin=${long}&destination=a`)).status, 400);
  assert.equal((await get(`/api/map/directions?origin=a&destination=${long}`)).status, 400);
  assert.equal((await get(`/api/map/places?type=golf_course&city=${long}`)).status, 400);
  assert.equal((await get('/api/map/places?type=Not%20A%20Type&city=a')).status, 400);
});

test('map lookups have an hourly limit, like the other paid lookups', async () => {
  // Incomplete on purpose: refused after the limiter has counted them, so no provider is contacted.
  const statuses = [];
  for (let i = 0; i < 110; i += 1) statuses.push((await get('/api/map/places')).status);
  const limitedAt = statuses.indexOf(429);
  assert.ok(limitedAt > 0 && limitedAt <= 100, `limited after ${limitedAt}; the general limit would only start at 120`);
});

test('the login is a cookie scripts cannot read, never in the answer, and it is enough to sign in', async () => {
  const post = (query, cookie) => fetch(`${BASE}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ query }),
  });
  const started = await post('mutation { startGuestSession { expiresAt profile { _id } } }');
  assert.equal(started.headers.get('cache-control'), 'no-store');
  const cookie = started.headers.get('set-cookie');
  assert.match(cookie, /^ff_session=[^;]+; /);
  for (const part of [/; HttpOnly/, /; SameSite=Strict/, /; Path=\//, /; Expires=/]) assert.match(cookie, part);
  const pair = cookie.split(';')[0];
  const body = await started.text();
  assert.ok(!body.includes(pair.split('=')[1]), 'the token is not in the answer');

  const me = await (await post('{ me { _id } }', `other=1; ${pair}`)).json();
  assert.equal(me.data.me._id, JSON.parse(body).data.startGuestSession.profile._id);
  assert.match((await post('mutation { logout }', pair)).headers.get('set-cookie'), /^ff_session=; .*Expires=Thu, 01 Jan 1970/);
});

test('over HTTPS the cookie is Secure and locked to this host', async () => {
  const { sessionCookie, readSessionCookie } = await import(new URL('../dist/utils/session.js', import.meta.url).href);
  const calls = [];
  const res = { cookie: (...args) => calls.push(args), clearCookie: (...args) => calls.push(args) };
  sessionCookie({ secure: true }, res).set('abc', new Date(0));
  assert.equal(calls[0][0], '__Host-ff_session');
  assert.deepEqual(calls[0][2], { httpOnly: true, secure: true, sameSite: 'strict', path: '/', expires: new Date(0) });
  // Over HTTPS a cookie without the locked name is ignored: another subdomain could have set it.
  assert.equal(readSessionCookie({ secure: true, headers: { cookie: 'ff_session=planted' } }), undefined);
  assert.equal(readSessionCookie({ secure: true, headers: { cookie: 'a=b; __Host-ff_session=good' } }), 'good');
});
