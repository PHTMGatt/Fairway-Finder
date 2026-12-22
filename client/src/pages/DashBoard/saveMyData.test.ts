import { describe, expect, it } from 'vitest';
import { myDataFile } from './saveMyData';

describe('download my data', () => {
  it('writes what is stored, readable, without internal labels', () => {
    const text = myDataFile({ __typename: 'Profile', name: 'Ann', trips: [{ __typename: 'Trip', name: 'Up north', players: [] }] });
    expect(JSON.parse(text)).toEqual({ name: 'Ann', trips: [{ name: 'Up north', players: [] }] });
    expect(text).toContain('\n  "name": "Ann"');
  });
});
