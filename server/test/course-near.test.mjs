import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist } from './helpers.mjs';

const { parseNear } = await dist('routes/courseRoutes.js');

test('reads the phone position for "courses near me"', () => {
  assert.deepEqual(parseNear('42.33', '-83.05'), { lat: 42.33, lng: -83.05 });
});

test('ignores a missing, partial or impossible position', () => {
  assert.equal(parseNear(undefined, undefined), null);
  assert.equal(parseNear('42.3', ''), null);
  assert.equal(parseNear('abc', '-83'), null);
  assert.equal(parseNear('91', '0'), null);
  assert.equal(parseNear('0', '181'), null);
});
