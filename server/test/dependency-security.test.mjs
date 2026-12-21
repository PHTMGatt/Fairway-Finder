// server/test/dependency-security.test.mjs — regression for the Apollo 5 / nodemailer 10 / bcrypt 6 upgrade (advisories)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import express from 'express';
import bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express4';

const major = (name) =>
  Number(JSON.parse(readFileSync(new URL(`../node_modules/${name}/package.json`, import.meta.url), 'utf8')).version.split('.')[0]);

test('patched major versions stay installed', () => {
  assert.ok(major('@apollo/server') >= 5);
  assert.ok(major('nodemailer') >= 10);
  assert.ok(major('bcrypt') >= 6);
});

/** What is wrong with the MongoDB driver copies in a lockfile. An empty list means all good. */
const driverProblems = (packages) => {
  const copies = Object.entries(packages).filter(([path]) => path.endsWith('node_modules/mongodb'));
  if (copies.length === 0) return ['no copy found'];
  return copies.flatMap(([path, { version, resolved, integrity }]) => {
    const [, big, small, patch] = (/^(\d+)\.(\d+)\.(\d+)$/.exec(version) ?? []).map(Number);
    const newEnough = big > 7 || (big === 7 && (small > 9 || (small === 9 && patch >= 1)));
    return [
      ...(newEnough ? [] : [`${path} is ${version}`]),
      ...(resolved === `https://registry.npmjs.org/mongodb/-/mongodb-${version}.tgz` ? [] : [`${path} is not from the npm registry`]),
      ...(integrity?.startsWith('sha512-') ? [] : [`${path} has no SHA-512 checksum`]),
    ];
  });
};

test('every copy of the MongoDB driver is 7.9.1 or newer and comes from npm', () => {
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  assert.deepEqual(driverProblems(lock.packages), []);
});

test('the MongoDB driver check refuses old, missing and foreign copies', () => {
  const copy = (version, extra) => ({
    'node_modules/mongodb': {
      version, resolved: `https://registry.npmjs.org/mongodb/-/mongodb-${version}.tgz`, integrity: 'sha512-x', ...extra,
    },
  });
  for (const version of ['7.9.1', '7.9.2', '7.10.0', '8.0.0']) assert.deepEqual(driverProblems(copy(version)), [], version);
  for (const version of ['6.22.0', '7.8.9', '7.9.0', '7.9.1-beta.1']) assert.equal(driverProblems(copy(version)).length, 1, version);
  assert.equal(driverProblems({}).length, 1);
  assert.equal(driverProblems(copy('7.10.0', { resolved: 'https://example.test/mongodb-7.10.0.tgz' })).length, 1);
  assert.equal(driverProblems(copy('7.10.0', { integrity: undefined })).length, 1);
});

test('Apollo 5 serves GraphQL over the express4 middleware', async () => {
  const apollo = new ApolloServer({
    typeDefs: 'type Query { ping: String }',
    resolvers: { Query: { ping: () => 'pong' } },
  });
  await apollo.start();
  const app = express();
  app.use('/graphql', express.json(), expressMiddleware(apollo));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ ping }' }),
    });
    assert.deepEqual((await res.json()).data, { ping: 'pong' });
  } finally {
    server.close();
    await apollo.stop();
  }
});

test('bcrypt 6 hashes and verifies', async () => {
  const hash = await bcrypt.hash('correct-horse', 4);
  assert.equal(await bcrypt.compare('correct-horse', hash), true);
  assert.equal(await bcrypt.compare('wrong', hash), false);
});

test('nodemailer 10 builds a transport', () => {
  assert.equal(typeof nodemailer.createTransport({ jsonTransport: true }).sendMail, 'function');
});
