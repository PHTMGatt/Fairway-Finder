// server/src/utils/deleteAccount.ts
// Removes an account and everything stored about its owner: trips (with the courses, places, players
// and scores inside them), pending email codes, and invites that name the address or were used by it.
import type { ProfileDoc } from '../models/Profile.js';
import EmailCode from '../models/EmailCode.js';
import Invite from '../models/Invite.js';
import Profile from '../models/Profile.js';
import Trip from '../models/Trip.js';

export const deleteAccount = async (profile: Pick<ProfileDoc, '_id' | 'email' | 'trips'>): Promise<void> => {
  const { _id, email } = profile;
  // Trips first: until they are gone the profile is the only way to find the older ones, so if this
  // stops halfway, asking again finishes the job.
  await Trip.deleteMany({ $or: [{ _id: { $in: profile.trips } }, { owner: _id }] });
  await EmailCode.deleteMany({ email });
  await Invite.deleteMany({ $or: [{ email }, { usedBy: _id }] });
  const last = await Profile.findOneAndDelete({ _id });
  // A trip saved from another phone in the meantime.
  await Trip.deleteMany({ $or: [{ _id: { $in: last?.trips ?? [] } }, { owner: _id }] });
};
