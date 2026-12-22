import { describe, expect, it } from 'vitest';

const css = Object.values(import.meta.glob<string>('../**/*.css', { query: '?raw', import: 'default', eager: true })).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const code = Object.values(import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true })).join('\n');

describe('design tokens', () => {
  // An undefined variable is silent: --ff-space-5 was missing, and the Weather page lost its spacing.
  it('every CSS variable used without a fallback is defined somewhere', () => {
    expect(css).toContain('--ff-space-4:'); // the files really were read
    const defined = new Set([
      ...[...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
      ...[...code.matchAll(/['"](--[\w-]+)['"]/g)].map((m) => m[1]),
    ]);
    const used = [...(css + code).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
    expect([...new Set(used)].filter((name) => !defined.has(name))).toEqual([]);
  });
});
