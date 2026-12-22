// server/test/private-output.test.mjs: what may leave the server in logs, errors and settings checks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GraphQLError } from 'graphql';
import { dist } from './helpers.mjs';

const { safeMessage } = await dist('utils/safeLog.js');
const { formatError } = await dist('utils/formatError.js');
const { getWeakEnvironment } = await dist('utils/runtimeEnvironment.js');
const { parseNear } = await dist('routes/courseRoutes.js');

test('log lines keep the host and drop keys, places and addresses', () => {
  const line = safeMessage(new Error('request to https://maps.example.com/v1/x?key=SECRET&origin=12+Hidden+Lane&near=42.12345,-83.1 failed'));
  assert.equal(line, 'request to [maps.example.com] failed');
  assert.equal(safeMessage(new Error('mongodb+srv unreachable; http://user:pw@host.example.com:80/db')), 'mongodb+srv unreachable; [host.example.com:80]');
  assert.equal(safeMessage(new Error('Mailbox <ann@example.com> is full')), 'Mailbox <[email]> is full');
  assert.equal(safeMessage('plain'), 'plain');
  assert.ok(safeMessage('x'.repeat(5000)).length <= 300);
});

test('unexpected errors reach the client as one plain sentence', () => {
  const original = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args.join(' '));
  try {
    const inside = { message: 'E11000 dup key ann@example.com', path: ['me'], extensions: { code: 'INTERNAL_SERVER_ERROR', stacktrace: ['x'] } };
    const out = formatError(inside, new Error('E11000 dup key ann@example.com'));
    assert.deepEqual(out, { message: 'Something went wrong. Please try again.', path: ['me'], extensions: { code: 'INTERNAL_SERVER_ERROR' } });
    assert.ok(logged[0].includes('E11000') && !logged[0].includes('ann@'));
  } finally {
    console.error = original;
  }
  const wanted = { message: 'Trip not found', extensions: { code: 'BAD_USER_INPUT' } };
  assert.equal(formatError(wanted, new GraphQLError('Trip not found')), wanted);
});

test('production needs a long secret and an encrypted database connection', () => {
  const JWT_SECRET_KEY = 'x'.repeat(32);
  const weak = (MONGODB_URI, secret = JWT_SECRET_KEY) => getWeakEnvironment({ MONGODB_URI, JWT_SECRET_KEY: secret }).length;
  assert.equal(weak('mongodb+srv://u:p@cluster.example.net/ff'), 0);
  assert.equal(weak('mongodb://a.example.net,b.example.net/ff?ssl=true&replicaSet=x'), 0);
  assert.equal(weak('mongodb://127.0.0.1:27017/ff'), 0, 'the same machine');
  assert.equal(weak('mongodb+srv://u:p@cluster.example.net/ff', 'short'), 1);
  assert.equal(weak('mongodb://u:p@db.example.net/ff'), 1);
  assert.equal(weak('mongodb://localhost.evil.example/ff'), 1);
  assert.equal(weak('mongodb+srv://u:p@cluster.example.net/ff?tls=false'), 1);
  assert.equal(weak('mongodb+srv://u:p@cluster.example.net/ff?tlsAllowInvalidCertificates=true'), 1);
  assert.ok(!getWeakEnvironment({ MONGODB_URI: 'mongodb://u:hunter2@db.example.net', JWT_SECRET_KEY: 'tiny' }).join().match(/hunter2|tiny/));
});

test('a phone position is rounded to about a kilometre before it is used', () => {
  assert.deepEqual(parseNear('42.331427', '-83.045754'), { lat: 42.33, lng: -83.05 });
});
