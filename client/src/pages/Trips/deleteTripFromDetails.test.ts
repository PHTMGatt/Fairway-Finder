import { describe, expect, it } from 'vitest';
import { deleteTripFromDetails } from './deleteTripFromDetails';

const trip = { _id: 'demo-trip', name: 'Fairway Finder Demo Round' };

describe('deleting a trip from its own page', () => {
  it('deletes the trip and leaves the page once confirmed', async () => {
    const calls: string[] = [];
    const message = await deleteTripFromDetails(
      trip,
      async ({ variables }) => { calls.push(`delete ${variables.tripId}`); },
      () => true,
      () => calls.push('leave')
    );
    expect(message).toBeNull();
    expect(calls).toEqual(['delete demo-trip', 'leave']);
  });

  it('stays on the page and deletes nothing when cancelled', async () => {
    const calls: string[] = [];
    const message = await deleteTripFromDetails(
      trip,
      async () => { calls.push('delete'); },
      () => false,
      () => calls.push('leave')
    );
    expect(message).toBeNull();
    expect(calls).toEqual([]);
  });

  it('stays on the page and shows the error when the delete fails', async () => {
    let left = false;
    const message = await deleteTripFromDetails(
      trip,
      async () => { throw new Error('Trip not found'); },
      () => true,
      () => { left = true; }
    );
    expect(message).toBe('Trip not found');
    expect(left).toBe(false);
  });
});
