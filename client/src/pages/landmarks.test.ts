import { describe, expect, it } from 'vitest';

// App.tsx renders the one <main> landmark around every route; a page adding its own nests a second
// <main>, which screen readers announce as two main regions.
const pages = import.meta.glob('./**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('page landmarks', () => {
  it('no page renders its own <main> inside the app shell', () => {
    const offenders = Object.entries(pages)
      .filter(([file, source]) => !file.includes('.test.') && /<main[\s>]/.test(source))
      .map(([file]) => file);
    expect(Object.keys(pages).length).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });
});
