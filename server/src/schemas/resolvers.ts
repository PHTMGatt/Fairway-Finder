// server/src/schemas/resolvers.ts

import { IResolvers } from '@graphql-tools/utils';
import bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import type { QueryFilter } from 'mongoose';
import Profile, { PASSWORD_ROUNDS } from '../models/Profile.js';
import type { ProfileDoc } from '../models/Profile.js';
import Trip from '../models/Trip.js';
import { claimInvite, isInviteUsable, markInviteUsedBy, releaseInvite } from '../models/Invite.js';
import { AuthenticationError, sessionExpiry, signToken } from '../utils/auth.js';
import { deleteAccount } from '../utils/deleteAccount.js';
import { UserInputError } from '../utils/errors.js';
import { codeEmail, emailCodesEnabled, sendMail } from '../utils/mailer.js';
import { CODE_ERROR_MESSAGE, checkCode, issueCode } from '../utils/emailCodes.js';
import { checkNewPassword } from '../utils/passwordRules.js';
import {
  codeLimiter,
  codesPerAddress,
  codesPerDevice,
  confirmFailures,
  enforceRateLimit,
  guestLimiter,
  loginLimiter,
  passwordPerAddress,
  passwordPerDevice,
  signupLimiter,
} from '../utils/rateLimit.js';
import { safeMessage } from '../utils/safeLog.js';
import type { SessionCookie } from '../utils/session.js';
import { LIMITS, checkRange, checkText } from '../utils/validate.js';
import {
  GUEST_MAX_TRIPS,
  createGuestProfile,
  isExpiredGuest,
  isReservedGuestEmail,
  isReservedGuestName,
} from '../utils/guest.js';
import { resetGuestDemoData, seedGuestDemoTrip } from '../utils/guestDemoSeed.js';

interface ProfileType {
  _id: unknown;
  name: string;
  email: string;
  issuedAt?: number;
  sessionVersion?: number;
}

interface Context {
  user?: ProfileType;
  ip?: string;
  session?: SessionCookie;
}

interface TripCourseInput {
  name: string;
  source?: string | null;
  providerId?: string | null;
  address?: string | null;
  location?: { lat: number; lng: number } | null;
  rating?: number | null;
  golfCourseApiId?: string | null;
  courseRating?: number | null;
  slope?: number | null;
}

const requireUserId = (context: Context): string => {
  if (!context.user?._id) {
    throw new AuthenticationError('Not authenticated');
  }
  return String(context.user._id);
};

const getCurrentProfile = async (context: Context) => {
  const userId = requireUserId(context);
  const profile = await Profile.findById(userId);

  if (!profile) {
    throw new AuthenticationError('Profile no longer exists');
  }
  // Note; Decided from the database record, never the token; TTL deletion can lag a minute
  if (isExpiredGuest(profile)) {
    throw new AuthenticationError('Your guest demo has ended', { reason: 'GUEST_EXPIRED' });
  }
  // Note; Signing out everywhere, or a new password, ends every login from before it
  if ((context.user?.sessionVersion ?? 0) !== (profile.sessionVersion ?? 0)) {
    throw signedOut();
  }
  // Note; The same, for logins and resets from before sessions had a version
  if (profile.passwordChangedAt && (context.user?.issuedAt ?? 0) < Math.floor(profile.passwordChangedAt.getTime() / 1000)) {
    throw new AuthenticationError('Your password changed. Please log in again.');
  }

  return profile;
};

const INVALID_LOGIN_MESSAGE = 'Invalid email or password';
const TIMING_DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), PASSWORD_ROUNDS);

const emailKey = (email: string) => String(email).trim().toLowerCase().slice(0, 254);

/** Checks a password. Takes equally long for an unknown address and for a hash of any age. */
const passwordMatches = async (stored: string | undefined, password: string): Promise<boolean> => {
  if (!stored) {
    await bcrypt.compare(password, TIMING_DUMMY_HASH);
    return false;
  }
  const ok = await bcrypt.compare(password, stored);
  // Each round doubles the work, so these add up to one hash at today's strength.
  for (let rounds = bcrypt.getRounds(stored); rounds < PASSWORD_ROUNDS; rounds += 1) await bcrypt.hash(password, rounds);
  return ok;
};

/** Asks for the password again before a change that can't be undone. */
const confirmPassword = async (profile: ProfileDoc, password: string, context: Context) => {
  enforceRateLimit(loginLimiter, context.ip);
  const account = String(profile._id);
  enforceRateLimit(confirmFailures, account);
  const stored = await Profile.findById(profile._id).select('+password');
  if (await passwordMatches(stored?.password, password)) return confirmFailures.refund(account);
  throw new UserInputError('That is not your current password', { invalidArgs: ['currentPassword'] });
};

/** Signs this browser in: the token goes into the cookie and never into the answer. */
const startSession = (profile: ProfileDoc, context: Context) => {
  const notAfter = profile.isGuest ? profile.expiresAt : undefined;
  const expiresAt = sessionExpiry(notAfter);
  context.session?.set(signToken(profile.name, profile.email, String(profile._id), { notAfter, sessionVersion: profile.sessionVersion }), expiresAt);
  return { expiresAt: expiresAt.toISOString(), profile };
};

const onDevice = (email: string, context: Context) => `${context.ip ?? 'unknown'} ${email}`;

/** A new code for this address, if the limits allow one more. */
const nextCode = (email: string, purpose: 'signup' | 'reset', context: Context) =>
  issueCode(email, purpose, Date.now(), () => {
    enforceRateLimit(codesPerDevice, onDevice(email, context));
    enforceRateLimit(codesPerAddress, email);
  });

// Note; Not awaited on purpose: waiting for the mail server would make the answer slower for
// addresses that have an account, which tells a stranger who is registered.
const sendCode = (email: string, purpose: 'signup' | 'reset', code: string) => {
  void sendMail(codeEmail(email, purpose, code)).catch((err) => {
    console.error(`Could not send a ${purpose} code:`, safeMessage(err));
  });
};

/** Only while the login that was just checked is still good. */
const sameSession = (profile: ProfileDoc) => ({ _id: profile._id, sessionVersion: profile.sessionVersion || { $in: [null, 0] } });
const signedOut = () => new AuthenticationError('You were signed out. Please log in again.');

/** Saves a new password and ends every login made with the old one. Null when `filter` finds no account. */
const setPassword = async (filter: QueryFilter<ProfileDoc>, password: string) => {
  // Hashed first, then one write that counts up from what is stored: a login that is renewed
  // during the slow hash is ended too.
  const hash = await bcrypt.hash(password, PASSWORD_ROUNDS);
  return Profile.findOneAndUpdate(
    filter,
    { $set: { password: hash, passwordChangedAt: new Date() }, $inc: { sessionVersion: 1 } },
    { returnDocument: 'after' }
  );
};

const toDuplicateKeyError = (err: any) => {
  if (err?.code !== 11000) return err;
  const field = Object.keys(err.keyPattern ?? err.keyValue ?? {})[0];
  return field === 'name'
    ? new UserInputError('Username already taken', { invalidArgs: ['name'] })
    : new UserInputError('Email already in use', { invalidArgs: ['email'] });
};

const profileOwnsTrip =(profile: { trips: any[] }, tripId: string) =>
  profile.trips.some((id) => id.toString() === tripId);

const requireOwnedTrip = async (tripId: string, context: Context) => {
  const profile = await getCurrentProfile(context);
  if (!profileOwnsTrip(profile, tripId)) {
    throw new UserInputError('Trip not found');
  }
  const trip = await Trip.findById(tripId);
  if (!trip) {
    throw new UserInputError('Trip not found');
  }
  return { profile, trip };
};

const optionalText = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const optionalField = <K extends string>(key: K, value?: string | null): { [P in K]?: string } => {
  const text = optionalText(value);
  return (text ? { [key]: text } : {}) as { [P in K]?: string };
};

const normalizeTripCourse = (input: TripCourseInput) => {
  checkText(input.name, 'courseName', 'Course name', LIMITS.courseName);
  for (const detail of [input.source, input.providerId, input.address, input.golfCourseApiId]) {
    if (detail && detail.length > LIMITS.courseDetail) {
      throw new UserInputError('Those course details are too long', { invalidArgs: ['course'] });
    }
  }
  return {
    name: input.name.trim(),
    ...optionalField('source', input.source),
    ...optionalField('providerId', input.providerId),
    ...optionalField('address', input.address),
    ...(input.location ? { location: { lat: input.location.lat, lng: input.location.lng } } : {}),
    ...(typeof input.rating === 'number' ? { rating: input.rating } : {}),
    ...optionalField('golfCourseApiId', input.golfCourseApiId),
    ...(typeof input.courseRating === 'number' ? { courseRating: input.courseRating } : {}),
    ...(typeof input.slope === 'number' ? { slope: input.slope } : {}),
  };
};

/** 18-hole score map ({ H1: 4, ... }) and total from a stored player's `scores` array. */
export const playerScoreCard = (p: any): { score: Record<string, number>; total: number } => {
  const stored: any[] = Array.isArray(p?.scores) ? p.scores : [];
  const score: Record<string, number> = {};
  let total = 0;
  for (let hole = 1; hole <= 18; hole += 1) {
    const value = stored.find((s: any) => s.hole === hole)?.score ?? 0;
    score[`H${hole}`] = value;
    total += value;
  }
  return { score, total };
};

const transformTrip = (trip: any) => {
  const transformedPlayers = trip.players.map((p: any) => {
    const { score, total } = playerScoreCard(p);
    return { name: p.name, score, total, handicap: p.handicap ?? null };
  });
  return {
    _id: trip._id,
    name: trip.name,
    date: trip.date,
    courses: trip.courses,
    players: transformedPlayers,
    handicap: trip.handicap,
  };
};

const resolvers: IResolvers<any, Context> = {
  // Mutations return raw Trip documents (players carry `scores`, not `score`).
  // Without these, Apollo cached `score: null` and the scorecard crashed after Add Player.
  Player: {
    score: (p) => (p.score && typeof p.score === 'object' ? p.score : playerScoreCard(p).score),
    total: (p) => (typeof p.total === 'number' ? p.total : playerScoreCard(p).total),
  },
  Profile: {
    isGuest: (profile) => profile.isGuest === true,
    expiresAt: (profile) => (profile.expiresAt ? new Date(profile.expiresAt).toISOString() : null),
  },
  Query: {
    authOptions: () => ({ emailCodes: emailCodesEnabled() }),
    me: async (_p, _a, context) => {
      const profile = await getCurrentProfile(context);
      return profile.populate('trips');
    },
    trips: async (_p, _a, context) => {
      const profile = await getCurrentProfile(context);
      return Trip.find({ _id: { $in: profile.trips } });
    },
    trip: async (_p, { id }: { id: string }, context) => {
      const { trip } = await requireOwnedTrip(id, context);
      return transformTrip(trip);
    },
  },
  Mutation: {
    addProfile: async (_p, { input }, context) => {
      enforceRateLimit(signupLimiter, context.ip);
      const { name, email, password, inviteCode } = input;
      checkNewPassword(password, { email, name });
      checkText(name, 'name', 'Username', LIMITS.username);
      if (isReservedGuestName(name)) throw new UserInputError('Usernames starting with "guest-" are reserved', { invalidArgs: ['name'] });
      if (isReservedGuestEmail(email)) throw new UserInputError('That email address is not allowed', { invalidArgs: ['email'] });
      const normalizedEmail = emailKey(email);
      const invalidInvite = () => new UserInputError('Invalid or expired invite code', { invalidArgs: ['inviteCode'] });
      if (!(await isInviteUsable(inviteCode, normalizedEmail))) throw invalidInvite();
      const existing = await Profile.findOne({ email: normalizedEmail });
      if (existing) throw new UserInputError('Email already in use', { invalidArgs: ['email'] });
      const invite = await claimInvite(inviteCode, normalizedEmail);
      if (!invite) throw invalidInvite();
      let profile;
      try {
        profile = await Profile.create({ name: name.trim(), email: normalizedEmail, password });
      } catch (err) {
        await releaseInvite(invite._id as any);
        throw toDuplicateKeyError(err);
      }
      await markInviteUsedBy(invite._id as any, profile._id as any);
      return startSession(profile, context);
    },
    login: async (_p, { email, password }, context) => {
      enforceRateLimit(loginLimiter, context.ip);
      const normalizedEmail = emailKey(email);
      const device = onDevice(normalizedEmail, context);
      enforceRateLimit(passwordPerDevice, device);
      enforceRateLimit(passwordPerAddress, normalizedEmail);
      const found = await Profile.findOne({ email: normalizedEmail }).select('+password');
      const profile = found?.isGuest ? null : found;
      // Note; An unfinished sign-up gets the same answer: any other one would tell a stranger, who can
      // start a sign-up for any address, that this one had no account.
      if (!(await passwordMatches(profile?.password, password)) || !profile || profile.emailVerified === false) {
        throw new AuthenticationError(INVALID_LOGIN_MESSAGE);
      }
      passwordPerDevice.refund(device);
      passwordPerAddress.refund(normalizedEmail);
      if (bcrypt.getRounds(profile.password) < PASSWORD_ROUNDS) {
        // Note; Hashed again at today's strength, unless the password changed in the meantime
        const stronger = await bcrypt.hash(password, PASSWORD_ROUNDS);
        await Profile.updateOne({ _id: profile._id, password: profile.password }, { $set: { password: stronger } });
      }
      return startSession(profile, context);
    },

    requestSignupCode: async (_p, { input }, context) => {
      enforceRateLimit(signupLimiter, context.ip);
      if (!emailCodesEnabled()) throw new UserInputError('Email sign-up is not available yet. Use an invite code.');
      const { name, email, password } = input;
      checkNewPassword(password, { email, name });
      checkText(name, 'name', 'Username', LIMITS.username);
      checkText(email, 'email', 'Email', 254);
      if (isReservedGuestName(name)) throw new UserInputError('Usernames starting with "guest-" are reserved', { invalidArgs: ['name'] });
      if (isReservedGuestEmail(email)) throw new UserInputError('That email address is not allowed', { invalidArgs: ['email'] });
      const normalizedEmail = emailKey(email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new UserInputError('Enter a real email address', { invalidArgs: ['email'] });

      const existing = await Profile.findOne({ email: normalizedEmail });
      const registered = !!existing && existing.emailVerified !== false;

      // Note; The name check and the wait between codes come before the "already registered" answer,
      // so they can't be used to find out which addresses have an account.
      if (await Profile.exists({ name: name.trim(), emailVerified: { $ne: false } })) {
        throw new UserInputError('That username is taken', { invalidArgs: ['name'] });
      }

      const issued = await nextCode(normalizedEmail, 'signup', context);
      if ('cooldownSeconds' in issued) {
        throw new UserInputError(`Wait ${issued.cooldownSeconds} seconds before asking for another code.`);
      }
      // Note; A verified/legacy account already owns this email: answer the same way, send nothing.
      if (registered) {
        await bcrypt.hash(password, PASSWORD_ROUNDS); // Note; the same work a new account takes
        return true;
      }
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      if (existing) {
        existing.pendingName = name.trim();
        existing.password = password;
        existing.unverifiedExpiresAt = expires;
        try {
          await existing.save();
        } catch (err) {
          throw toDuplicateKeyError(err);
        }
      } else {
        try {
          await Profile.create({
            name: `signup-${randomBytes(12).toString('hex')}`,
            pendingName: name.trim(),
            email: normalizedEmail,
            password,
            emailVerified: false,
            unverifiedExpiresAt: expires,
          });
        } catch (err) {
          throw toDuplicateKeyError(err);
        }
      }
      sendCode(normalizedEmail, 'signup', issued.code);
      return true;
    },

    verifyEmail: async (_p, { email, code, password }, context) => {
      enforceRateLimit(codeLimiter, context.ip);
      const normalizedEmail = emailKey(email);
      const result = await checkCode(normalizedEmail, 'signup', String(code));
      if (result !== 'ok') throw new UserInputError(CODE_ERROR_MESSAGE, { invalidArgs: ['code'] });
      const expired = () => new UserInputError('That sign-up expired. Please sign up again.');
      const pending = await Profile.findOne({ email: normalizedEmail, emailVerified: false }).select('+password');
      if (!pending) throw expired();
      // Note; Someone else can sign up with the same address while the code is on its way, which
      // stores their password. Only the person who chose the stored password can finish.
      if (!(await passwordMatches(pending.password, password))) {
        throw new UserInputError('This sign-up was changed after you started it. Ask for a new code.', { invalidArgs: ['code'] });
      }
      const profile = await Profile.findOneAndUpdate(
        { _id: pending._id, emailVerified: false, password: pending.password },
        { $set: { emailVerified: true, name: pending.pendingName ?? pending.name }, $unset: { unverifiedExpiresAt: 1, pendingName: 1 } },
        { returnDocument: 'after' }
      ).catch((err) => {
        if (err?.code === 11000) throw new UserInputError('That username was just taken. Sign up again with another one.', { invalidArgs: ['name'] });
        throw err;
      });
      if (!profile) throw expired();
      return startSession(profile, context);
    },

    requestPasswordReset: async (_p, { email }, context) => {
      enforceRateLimit(codeLimiter, context.ip);
      if (!emailCodesEnabled()) throw new UserInputError('Password reset by email is not available yet.');
      const normalizedEmail = emailKey(email);
      const profile = await Profile.findOne({ email: normalizedEmail });
      // Note; Same work and same answer whether or not the account exists: an address without one
      // gets a code too, which is never sent and is gone after 15 minutes.
      const issued = await nextCode(normalizedEmail, 'reset', context);
      if ('cooldownSeconds' in issued || !profile || profile.isGuest || profile.emailVerified === false) return true;
      sendCode(normalizedEmail, 'reset', issued.code);
      return true;
    },

    resetPassword: async (_p, { email, code, password }, context) => {
      enforceRateLimit(codeLimiter, context.ip);
      checkNewPassword(password, { email });
      const normalizedEmail = emailKey(email);
      const result = await checkCode(normalizedEmail, 'reset', String(code));
      if (result !== 'ok') throw new UserInputError(CODE_ERROR_MESSAGE, { invalidArgs: ['code'] });
      const profile = await setPassword({ email: normalizedEmail, isGuest: { $ne: true }, emailVerified: { $ne: false } }, password);
      if (!profile) throw new UserInputError(CODE_ERROR_MESSAGE, { invalidArgs: ['code'] });
      return startSession(profile, context);
    },
    startGuestSession: async (_p, _a, context) => {
      enforceRateLimit(guestLimiter, context.ip);
      const profile = await createGuestProfile();
      try {
        await seedGuestDemoTrip(profile);
      } catch (error) {
        await Profile.deleteOne({ _id: profile._id, isGuest: true });
        throw error;
      }
      return startSession(profile, context);
    },
    logout: (_p, _a, context) => {
      context.session?.clear();
      return true;
    },
    changePassword: async (_p, { currentPassword, password }, context) => {
      const profile = await getCurrentProfile(context);
      if (profile.isGuest) throw new UserInputError('A guest has no password');
      checkNewPassword(password, profile);
      await confirmPassword(profile, currentPassword, context);
      const changed = await setPassword(sameSession(profile), password);
      if (!changed) throw signedOut();
      return startSession(changed, context);
    },
    signOutEverywhere: async (_p, _a, context) => {
      const current = await getCurrentProfile(context);
      const profile = await Profile.findOneAndUpdate(sameSession(current), { $inc: { sessionVersion: 1 } }, { returnDocument: 'after' });
      if (!profile) throw signedOut();
      return startSession(profile, context);
    },
    deleteAccount: async (_p, { password }, context) => {
      const profile = await getCurrentProfile(context);
      if (!profile.isGuest) await confirmPassword(profile, password ?? '', context);
      await deleteAccount(profile);
      context.session?.clear();
      return true;
    },
    resetGuestDemo: async (_p, _a, context) => {
      const profile = await getCurrentProfile(context);
      if (!profile.isGuest) {
        throw new UserInputError('Demo reset is only available in Demo Mode');
      }
      await resetGuestDemoData(profile);
      return Profile.findById(profile._id).populate('trips');
    },
    addTrip: async (_p, { input }, context) => {
      checkText(input.name, 'name', 'Trip name', LIMITS.tripName);
      checkText(input.date, 'date', 'Trip date', LIMITS.tripDate);
      const selectedCourse: TripCourseInput | null = input.course ?? (typeof input.courseName === 'string' ? { name: input.courseName } : null);
      if (!selectedCourse) throw new UserInputError('A course is required', { invalidArgs: ['course'] });
      const course = normalizeTripCourse(selectedCourse);
      const profile = await getCurrentProfile(context);
      const trip = await Trip.create({
        name: input.name,
        date: input.date,
        courses: [course],
        owner: profile._id,
        ...(profile.isGuest ? { isGuest: true, expiresAt: profile.expiresAt } : {}),
      });

      // Link the trip atomically. For guests, the array-position predicate makes the three-trip
      // limit part of the MongoDB write so concurrent requests cannot race past the demo cap.
      const linkedProfile = await Profile.findOneAndUpdate(
        profile.isGuest
          ? {
              _id: profile._id,
              isGuest: true,
              expiresAt: { $gt: new Date() },
              [`trips.${GUEST_MAX_TRIPS - 1}`]: { $exists: false },
            }
          : { _id: profile._id, [`trips.${LIMITS.tripsPerAccount - 1}`]: { $exists: false } },
        { $push: { trips: trip._id } },
        { returnDocument: 'after', runValidators: true }
      );

      if (!linkedProfile) {
        // Never leave an unowned trip behind when the guest cap/expiry wins the race.
        await Trip.deleteOne({ _id: trip._id });
        if (profile.isGuest) {
          const current = await Profile.findById(profile._id);
          if (!current || isExpiredGuest(current)) {
            throw new AuthenticationError('Your guest demo has ended', { reason: 'GUEST_EXPIRED' });
          }
          throw new UserInputError(`The guest demo is limited to ${GUEST_MAX_TRIPS} trips`);
        }
        if (await Profile.exists({ _id: profile._id })) throw new UserInputError(`An account can have at most ${LIMITS.tripsPerAccount} trips`);
        throw new AuthenticationError('Profile no longer exists');
      }
      return trip;
    },
    deleteTrip: async (_p, { tripId }, context) => {
      const { profile, trip } = await requireOwnedTrip(tripId, context);
      const unlinkedProfile = await Profile.findOneAndUpdate(
        { _id: profile._id, trips: trip._id },
        { $pull: { trips: trip._id } },
        { returnDocument: 'after', runValidators: true }
      );
      if (!unlinkedProfile) throw new UserInputError('Trip not found');
      await trip.deleteOne();
      return trip;
    },
    addCourseToTrip: async (_p, { tripId, courseName }, context) => {
      checkText(courseName, 'courseName', 'Course name', LIMITS.courseName);
      await requireOwnedTrip(tripId, context);
      const updated = await Trip.findOneAndUpdate(
        { _id: tripId, [`courses.${LIMITS.coursesPerTrip - 1}`]: { $exists: false } },
        { $push: { courses: { name: courseName } } },
        { returnDocument: 'after', runValidators: true }
      );
      if (!updated) throw new UserInputError(`A trip can have at most ${LIMITS.coursesPerTrip} courses`);
      return updated;
    },
    removeCourseFromTrip: async (_p, { tripId, courseId }, context) => {
      const { trip } = await requireOwnedTrip(tripId, context);
      const courseIndex = trip.courses.findIndex((course) => course._id.toString() === courseId);
      if (courseIndex === -1) throw new UserInputError('Course not found on this trip');
      trip.courses.splice(courseIndex, 1);
      await trip.save();
      return trip;
    },
    addPlayer: async (_p, { tripId, name }, context) => {
      checkText(name, 'name', 'Player name', LIMITS.playerName);
      const normalizedName = name.trim();
      const { trip } = await requireOwnedTrip(tripId, context);
      if (trip.players.some((p) => p.name === normalizedName)) throw new UserInputError('That player is already on this trip', { invalidArgs: ['name'] });
      const fullScores = Array.from({ length: 18 }, (_, i) => ({ hole: i + 1, score: 0 }));
      const updated = await Trip.findOneAndUpdate(
        { _id: tripId, 'players.name': { $ne: normalizedName }, [`players.${LIMITS.playersPerTrip - 1}`]: { $exists: false } },
        { $push: { players: { name: normalizedName, scores: fullScores } } },
        { returnDocument: 'after', runValidators: true }
      );
      if (!updated) {
        const current = await Trip.findById(tripId).select('players.name').lean();
        if (current?.players.some((p) => p.name === normalizedName)) throw new UserInputError('That player is already on this trip', { invalidArgs: ['name'] });
        throw new UserInputError(`A trip can have at most ${LIMITS.playersPerTrip} players`);
      }
      return updated;
    },
    removePlayer: async (_p, { tripId, name }, context) => {
      await requireOwnedTrip(tripId, context);
      return Trip.findByIdAndUpdate(tripId, { $pull: { players: { name } } }, { returnDocument: 'after', runValidators: true });
    },
    updateScore: async (_p, { tripId, player, hole, score }, context) => {
      checkRange(hole, 'hole', 'Hole', LIMITS.hole, true);
      checkRange(score, 'score', 'Score', LIMITS.score, true);
      await requireOwnedTrip(tripId, context);
      // Note; One atomic write per score, found by name and hole. Loading, changing and saving the
      // whole trip let two phones (or a player removed meanwhile) overwrite each other.
      const byName = { 'p.name': player };
      const updated =
        (await Trip.findOneAndUpdate(
          { _id: tripId, players: { $elemMatch: { name: player, 'scores.hole': hole } } },
          { $set: { 'players.$[p].scores.$[s].score': score } },
          { arrayFilters: [byName, { 's.hole': hole }], returnDocument: 'after', runValidators: true }
        )) ??
        (await Trip.findOneAndUpdate(
          { _id: tripId, players: { $elemMatch: { name: player, 'scores.hole': { $ne: hole } } } },
          { $push: { 'players.$[p].scores': { hole, score } } },
          { arrayFilters: [byName], returnDocument: 'after', runValidators: true }
        ));
      if (!updated) throw new UserInputError('Player not found');
      return updated;
    },
    updateTripHandicap: async (_p, { tripId, handicap }, context) => {
      checkRange(handicap, 'handicap', 'Handicap', LIMITS.handicap);
      const { trip } = await requireOwnedTrip(tripId, context);
      trip.handicap = handicap;
      await trip.save();
      return trip;
    },
    updatePlayerHandicap: async (_p, { tripId, name, handicap }: { tripId: string; name: string; handicap: number }, context) => {
      checkRange(handicap, 'handicap', 'Handicap', LIMITS.handicap);
      await requireOwnedTrip(tripId, context);
      const updated = await Trip.findOneAndUpdate(
        { _id: tripId, 'players.name': name },
        { $set: { 'players.$[p].handicap': handicap } },
        { arrayFilters: [{ 'p.name': name }], returnDocument: 'after', runValidators: true }
      );
      if (!updated) throw new UserInputError('Player not found');
      return updated;
    },
  },
};

export default resolvers;