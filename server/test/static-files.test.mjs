// server/test/static-files.test.mjs — caching, missing assets, the app fallback, and shutdown
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { dist } from './helpers.mjs';

test('hashed assets are cached for good; pages are always re-checked; old assets are a 404', async () => {
  const { serveClient } = await dist('utils/staticFiles.js');
  const dir = mkdtempSync(path.join(tmpdir(), 'ff-static-'));
  mkdirSync(path.join(dir, 'assets'));
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>app</title>');
  writeFileSync(path.join(dir, 'assets', 'index-abc123.js'), 'export {};');
  const app = express();
  serveClient(app, dir);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const get = async (url) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`);
    return { status: res.status, cache: res.headers.get('cache-control'), text: await res.text() };
  };
  try {
    assert.match((await get('/assets/index-abc123.js')).cache, /max-age=31536000, immutable/);
    for (const url of ['/', '/index.html', '/trip/42']) {
      const page = await get(url);
      assert.equal(page.status, 200, url);
      assert.equal(page.cache, 'no-cache', url);
      assert.match(page.text, /<title>app/);
    }
    const stale = await get('/assets/index-old999.js');
    assert.equal(stale.status, 404);
    assert.equal(stale.cache, 'no-store');
    assert.doesNotMatch(stale.text, /<title>/);
  } finally {
    await new Promise((r) => server.close(r));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('shutdown finishes requests, then closes the database, then exits once', async () => {
  const { createShutdown } = await dist('utils/shutdown.js');
  const order = [];
  const server = { close: (done) => { order.push('server'); done(); }, closeIdleConnections: () => {} };
  const shutdown = createShutdown(server, {
    closeDatabase: async () => order.push('database'),
    exit: (code) => order.push(`exit ${code}`),
  });
  await Promise.all([shutdown(), shutdown()]);
  assert.deepEqual(order, ['server', 'database', 'exit 0']);
});

test('shutdown gives up on a stuck request', async () => {
  const { createShutdown } = await dist('utils/shutdown.js');
  const code = await new Promise((exit) => {
    createShutdown({ close: () => {}, closeIdleConnections: () => {} }, { closeDatabase: async () => {}, exit, graceMs: 20 })();
  });
  assert.equal(code, 1);
});
