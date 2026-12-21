import { afterEach, describe, expect, it } from 'vitest';
import { googleMapsDirectionsUrl, MAP_PROBLEM_MESSAGES, onMapsAuthFailure, resetMapsAuthFailure } from './mapProblems';

afterEach(() => resetMapsAuthFailure());

describe('Directions map problems', () => {
  it('speaks plainly and never points at the JavaScript console', () => {
    for (const message of Object.values(MAP_PROBLEM_MESSAGES)) {
      expect(message).not.toMatch(/console|javascript|api/i);
    }
  });

  it('falls back to a keyless Google Maps directions link', () => {
    const url = new URL(googleMapsDirectionsUrl(' Detroit, MI ', 'Ann Arbor, MI'));
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
    expect(url.searchParams.get('origin')).toBe('Detroit, MI');
    expect(url.searchParams.get('destination')).toBe('Ann Arbor, MI');
    expect(url.searchParams.has('key')).toBe(false);
  });

  it('hears Google key failures, including ones that happened before it subscribed', () => {
    const target = {} as Window & { gm_authFailure?: () => void };
    let early = 0;
    let late = 0;
    onMapsAuthFailure(() => { early += 1; }, target);
    target.gm_authFailure?.();
    onMapsAuthFailure(() => { late += 1; }, target);
    expect(early).toBe(1);
    expect(late).toBe(1);
  });
});
