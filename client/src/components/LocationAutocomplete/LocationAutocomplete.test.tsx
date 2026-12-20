import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LocationAutocomplete from './LocationAutocomplete';
import { MENU_MESSAGES, menuStatus, nextActiveIndex, parseSuggestions } from './locationAutocomplete.utils';

const sample = [
  { label: 'Hell, MI · Livingston County', value: 'Hell, MI' },
  { label: 'Helena, MT', value: 'Helena, MT' },
];

describe('city type-ahead state', () => {
  it('stays hidden until two letters are typed and a lookup finished', () => {
    expect(menuStatus({ query: 'h', suggestions: sample, failed: false, searched: true })).toBe('hidden');
    expect(menuStatus({ query: 'hell', suggestions: [], failed: false, searched: false })).toBe('hidden');
  });

  it('shows results, a plain "nothing found", or a plain failure', () => {
    expect(menuStatus({ query: 'hell', suggestions: sample, failed: false, searched: true })).toBe('results');
    expect(menuStatus({ query: 'zzqx', suggestions: [], failed: false, searched: true })).toBe('empty');
    expect(menuStatus({ query: 'hell', suggestions: [], failed: true, searched: true })).toBe('error');
    expect(MENU_MESSAGES.error).toMatch(/still type the city/);
  });

  it('arrow keys wrap, Home and End jump', () => {
    expect(nextActiveIndex('ArrowDown', -1, 3)).toBe(0);
    expect(nextActiveIndex('ArrowDown', 2, 3)).toBe(0);
    expect(nextActiveIndex('ArrowUp', 0, 3)).toBe(2);
    expect(nextActiveIndex('End', 0, 3)).toBe(2);
    expect(nextActiveIndex('Home', 2, 3)).toBe(0);
    expect(nextActiveIndex('ArrowDown', 0, 0)).toBe(-1);
  });

  it('keeps at most four well-formed suggestions', () => {
    const many = [...sample, ...sample, ...sample, { label: 1 }, null];
    expect(parseSuggestions(many)).toHaveLength(4);
    expect(parseSuggestions({ error: 'down' })).toEqual([]);
  });
});

describe('city type-ahead markup', () => {
  it('is a labelled combobox wired to its listbox, with browser autofill off', () => {
    const html = renderToStaticMarkup(
      <LocationAutocomplete id="city" value="" onChange={() => {}} placeholder="City, state" />
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toMatch(/aria-controls="([^"]+)"[\s\S]*<ul id="\1"[^>]*role="listbox"/);
    expect(html).toMatch(/autocomplete="off"/i);
  });
});
