// server/test/query-limits.test.mjs — one GraphQL request can't nest or alias its way into a flood
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSchema, parse, specifiedRules, validate } from 'graphql';
import { dist } from './helpers.mjs';

const { queryLimits, MAX_QUERY_FIELDS } = await dist('utils/queryLimits.js');
const typeDefs = (await dist('schemas/typeDefs.js')).default;
const schema = buildSchema(typeDefs);
const loop = buildSchema('type Node { id: ID next: Node } type Query { node: Node }');
const codes = (target, source) =>
  validate(target, parse(source), [...specifiedRules, queryLimits()]).map((e) => e.extensions.code ?? e.message);

test('every query and mutation the app sends is inside the limits', () => {
  for (const file of ['queries', 'mutations']) {
    const source = readFileSync(new URL(`../../client/src/utils/${file}.ts`, import.meta.url), 'utf8');
    // One document holds every operation, so shared fragments resolve like they do in the client.
    const blocks = [...source.matchAll(/gql`([^`]*)`/g)].map((m) => m[1].replace(/\$\{\w+\}/g, ''));
    assert.ok(blocks.length > 3, `${file} found`);
    assert.deepEqual(codes(schema, blocks.join('\n')), []);
  }
});

test('deep nesting is refused', () => {
  const nested = (depth) => `{ node ${'{ next '.repeat(depth)}{ id }${' }'.repeat(depth)} }`;
  assert.deepEqual(codes(loop, nested(3)), []);
  assert.deepEqual(codes(loop, nested(20)), ['QUERY_TOO_LARGE']);
});

test('alias floods are refused', () => {
  const aliases = Array.from({ length: MAX_QUERY_FIELDS + 1 }, (_, i) => `a${i}: __typename b${i}: authOptions { emailCodes }`);
  assert.deepEqual(codes(schema, `{ ${aliases.join(' ')} }`), ['QUERY_TOO_LARGE']);
});

test('fragments that multiply each other are counted, quickly', () => {
  const doubling = Array.from({ length: 40 }, (_, i) => `fragment F${i} on Node { a: id ...F${i + 1} ...F${i + 1} }`);
  const started = Date.now();
  const source = `{ node { ...F0 } } ${doubling.join(' ')} fragment F40 on Node { id }`;
  const errors = validate(loop, parse(source), [queryLimits()]);
  assert.equal(errors[0]?.extensions.code, 'QUERY_TOO_LARGE');
  assert.ok(Date.now() - started < 1000);
});

test('a fragment cycle is reported, not followed forever', () => {
  const errors = codes(loop, '{ node { ...A } } fragment A on Node { next { ...A } }');
  assert.match(errors.join(), /Cannot spread fragment/);
});
