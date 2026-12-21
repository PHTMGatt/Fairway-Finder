// A database reply that comes too late must never be handed to the next request.
// A small relay sits between Mongoose and the in-memory MongoDB and can hold back the replies to `people` queries.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import mongoose from 'mongoose';
import { startTestDb } from './helpers.mjs';

let db;
let relay;
let slow;
let holding = false;
const held = [];
const sockets = new Set();

const release = () => {
  holding = false;
  for (const send of held.splice(0)) send();
};

/** Runs a request whose reply is held back, and proves the reply was ready but late. */
const timeOut = async (request) => {
  assert.equal(held.length, 0);
  holding = true;
  await assert.rejects(request(), /timed out|timeout/i);
  assert.ok(held.length > 0, 'the database answered, and the relay held that answer back');
  release();
};

before(async () => {
  db = await startTestDb('ff_timeout');
  const { port, pathname } = new URL(db.uri);
  relay = net.createServer((client) => {
    const server = net.connect(Number(port), '127.0.0.1');
    for (const socket of [client, server]) {
      sockets.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => { client.destroy(); server.destroy(); sockets.delete(socket); });
    }
    let late = false; // this connection's query is being held
    client.on('data', (bytes) => {
      if (holding && bytes.includes('people')) late = true;
      server.write(bytes);
    });
    server.on('data', (bytes) => {
      const send = () => { if (!client.destroyed) client.write(bytes); };
      if (holding && late) held.push(send);
      else { late = false; send(); }
    });
  });
  await new Promise((ready) => relay.listen(0, '127.0.0.1', ready));
  // One connection, so the next request has to reuse it or replace it.
  slow = await mongoose.createConnection(`mongodb://127.0.0.1:${relay.address().port}${pathname}`, {
    directConnection: true, maxPoolSize: 1, socketTimeoutMS: 400, serverSelectionTimeoutMS: 5000,
  }).asPromise();
  const people = slow.collection('people');
  await people.insertMany([{ name: 'Ann', secret: 'A' }, { name: 'Ben', secret: 'B' }]);
});

after(async () => {
  release();
  await slow?.close();
  for (const socket of sockets) socket.destroy();
  if (relay) await new Promise((closed) => relay.close(closed));
  await db?.stop();
});

test('after a timeout, the next request gets its own reply', { timeout: 20_000 }, async () => {
  const people = slow.collection('people');
  for (let round = 0; round < 3; round += 1) {
    await timeOut(() => people.findOne({ name: 'Ann' }));
    const reply = await people.findOne({ name: 'Ben' });
    assert.equal(reply?.secret, 'B', `round ${round + 1}`);
  }
});

test('after a write times out, the next request gets its own reply', { timeout: 20_000 }, async () => {
  const people = slow.collection('people');
  await timeOut(() => people.updateOne({ name: 'Ann' }, { $set: { seen: true } }));
  const reply = await people.findOne({ name: 'Ben' });
  assert.equal(reply?.secret, 'B');
});
