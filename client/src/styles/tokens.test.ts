import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(__dirname, '..');
const read = (extension: RegExp) =>
  (readdirSync(src, { recursive: true }) as string[])
    .filter((file) => extension.test(file) && !file.includes('.test.'))
    .map((file) => readFileSync(join(src, file), 'utf8'))
    .join('\n');

describe('design tokens', () => {
  // An undefined variable is silent: --ff-space-5 was missing, and the Weather page lost its spacing.
  it('every CSS variable used without a fallback is defined somewhere', () => {
    const css = read(/\.css$/).replace(/\/\*[\s\S]*?\*\//g, '');
    const code = read(/\.tsx?$/);
    const defined = new Set([
      ...[...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
      ...[...code.matchAll(/['"](--[\w-]+)['"]/g)].map((m) => m[1]),
    ]);
    const used = [...(css + code).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
    expect([...new Set(used)].filter((name) => !defined.has(name))).toEqual([]);
  });
});
