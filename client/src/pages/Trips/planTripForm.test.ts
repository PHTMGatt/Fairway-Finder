import { afterEach, describe, expect, it } from 'vitest';
import { todayIso } from '../Courses/useStartRound';
import { nextTripName } from './planTripForm';
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;

describe('nextTripName', () => {
  it('fills an empty name with the course name', () => {
    expect(nextTripName('', '', 'Arcadia Bluffs')).toBe('Arcadia Bluffs');
  });

  it('never overwrites text the user typed', () => {
    expect(nextTripName('Boys weekend', '', 'Arcadia Bluffs')).toBe('Boys weekend');
    expect(nextTripName('Boys weekend', 'Arcadia Bluffs', 'Pebble Beach')).toBe('Boys weekend');
  });

  it('replaces a still-untouched auto-filled name when the course changes', () => {
    expect(nextTripName('Arcadia Bluffs', 'Arcadia Bluffs', 'Pebble Beach')).toBe('Pebble Beach');
  });

  it('treats an edited auto-filled name as the user\'s own', () => {
    expect(nextTripName('Arcadia Bluffs trip', 'Arcadia Bluffs', 'Pebble Beach')).toBe(
      'Arcadia Bluffs trip'
    );
  });
});

describe('Plan Ahead default date', () => {
  const originalTz = env.TZ;
  afterEach(() => {
    if (originalTz === undefined) delete env.TZ;
    else env.TZ = originalTz;
  });

  it('uses the local day at 9:30 pm in New York, where UTC is already tomorrow', () => {
    env.TZ = 'America/New_York';
    const evening = new Date('2026-11-29T02:30:00Z'); // 9:30 pm EST on Nov 28
    expect(evening.toISOString().slice(0, 10)).toBe('2026-11-29');
    expect(todayIso(evening)).toBe('2026-11-28');
  });

  it('uses the local day at 11:30 pm in Los Angeles', () => {
    env.TZ = 'America/Los_Angeles';
    expect(todayIso(new Date('2026-12-01T07:30:00Z'))).toBe('2026-11-30');
  });
});
