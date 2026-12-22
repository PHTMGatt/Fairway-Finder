// server/src/schemas/resolvers.ts

import { IResolvers } from '@graphql-tools/utils';
import bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import Profile from '../models/Profile.js';
import Trip from '../models/Trip.js';
import { claimInvite, isInviteUsable, markInviteUsedBy, releaseInvite } from '../models/Invite.js';
import { AuthenticationError, signToken } from '../utils/auth.js';
import { UserInputError } from '../utils/errors.js';
import { codeEmail, emailCodesEnabled, sendMail } from '../utils/mailer.js';
import { checkCode, codeErrorMessage, issueCode } from '../utils/emailCodes.js';
import { codeLimiter, enforceRateLimit, guestLimiter, loginLimiter, signupLimiter } from '../utils/rateLimit.js';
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
}

interface Context {
  user?: ProfileType;
  ip?: string;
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
  // Note; A password reset signs out every other device, including whoever prompted the reset
  if (profile.passwordChangedAt && (context.user?.issuedAt ?? 0) < Math.floor(profile.passwordChangedAt.getTime() / 1000)) {
    throw new AuthenticationError('Your password changed. Please log in again.');
  }

  return profile;
};

const INVALID_LOGIN_MESSAGE = 'Invalid email or password';
const TIMING_DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 10);
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;

// Note; Not awaited on purpose: waiting for the mail server would make the answer slower for
// addresses that have an account, which tells a stranger who is registered.
const sendCode = (email: string, purpose: 'signup' | 'reset', code: string) => {
  void sendMail(codeEmail(email, purpose, code)).catch((err) => {
    console.error(`Could not send a ${purpose} code:`, err instanceof Error ? err.message : err);
  });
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
      if (password.length < PASSWORD_MIN_LENGTH || Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
        throw new UserInputError(`Password must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_BYTES} characters`, { invalidArgs: ['password'] });
      }
      checkText(name, 'name', 'Username', LIMITS.username);
      if (isReservedGuestName(name)) throw new UserInputError('Usernames starting with "guest-" are reserved', { invalidArgs: ['name'] });
      if (isReservedGuestEmail(email)) throw new UserInputError('That email address is not allowed', { invalidArgs: ['email'] });
      const normalizedEmail = email.trim().toLowerCase();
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
      const token = signToken(profile.name, profile.email, profile._id as unknown as string);
      return { token, profile };
    },
    login: async (_p, { email, password }, context) => {
      enforceRateLimit(loginLimiter, context.ip);
      const normalizedEmail = email.trim().toLowerCase();
      const profile = await Profile.findOne({ email: normalizedEmail }).select('+password');
      if (!profile || profile.isGuest) {
        await bcrypt.compare(password, TIMING_DUMMY_HASH);
        throw new AuthenticationError(INVALID_LOGIN_MESSAGE);
      }
      const valid = await profile.isCorrectPassword(password);
      if (!valid) throw new AuthenticationError(INVALID_LOGIN_MESSAGE);
      if (profile.emailVerified === false) {
        throw new AuthenticationError('Check your email for the 6-digit code to finish signing up.');
      }
      const token = signToken(profile.name, profile.email, profile._id as unknown as string);
      return { token, profile };
    },

    requestSignupCode: async (_p, { input }, context) => {
      enforceRateLimit(signupLimiter, context.ip);
      if (!emailCodesEnabled()) throw new UserInputError('Email sign-up is not available yet. Use an invite code.');
      const { name, email, password } = input;
      if (password.length < PASSWORD_MIN_LENGTH || Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
        throw new UserInputError(`Password must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_BYTES} characters`, { invalidArgs: ['password'] });
      }
      checkText(name, 'name', 'Username', LIMITS.username);
      checkText(email, 'email', 'Email', 254);
      if (isReservedGuestName(name)) throw new UserInputError('Usernames starting with "guest-" are reserved', { invalidArgs: ['name'] });
      if (isReservedGuestEmail(email)) throw new UserInputError('That email address is not allowed', { invalidArgs: ['email'] });
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new UserInputError('Enter a real email address', { invalidArgs: ['email'] });

      const existing = await Profile.findOne({ email: normalizedEmail });
      const registered = !!existing && existing.emailVerified !== false;

      // Note; The name check and the wait between codes come before the "already registered" answer,
      // so they can't be used to find out which addresses have an account.
      const nameOwner = await Profile.findOne({ name: name.trim() });
      if (nameOwner && (registered || String(nameOwner._id) !== String(existing?._id))) {
        throw new UserInputError('That username is taken', { invalidArgs: ['name'] });
      }

      const issued = await issueCode(normalizedEmail, 'signup');
      if ('cooldownSeconds' in issued) {
        throw new UserInputError(`Wait ${issued.cooldownSeconds} seconds before asking for another code.`);
      }
      // Note; A verified/legacy account already owns this email: answer the same way, send nothing.
      if (registered) {
        await bcrypt.hash(password, 10); // Note; the same work a new account takes
        return true;
      }
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      if (existing) {
        existing.name = name.trim();
        existing.password = password;
        existing.unverifiedExpiresAt = expires;
        await existing.save();
      } else {
        try {
          await Profile.create({ name: name.trim(), email: normalizedEmail, password, emailVerified: false, unverifiedExpiresAt: expires });
        } catch (err) {
          throw toDuplicateKeyError(err);
        }
      }
      sendCode(normalizedEmail, 'signup', issued.code);
      return true;
    },

    verifyEmail: async (_p, { email, code, password }, context) => {
      enforceRateLimit(codeLimiter, context.ip);
      const normalizedEmail = String(email).trim().toLowerCase();
      const result = await checkCode(normalizedEmail, 'signup', String(code));
      if (result !== 'ok') throw new UserInputError(codeErrorMessage(result), { invalidArgs: ['code'] });
      const expired = () => new UserInputError('That sign-up expired. Please sign up again.');
      const pending = await Profile.findOne({ email: normalizedEmail, emailVerified: false }).select('+password');
      if (!pending) throw expired();
      // Note; Someone else can sign up with the same address while the code is on its way, which
      // stores their password. Only the person who chose the stored password can finish.
      if (!(await pending.isCorrectPassword(password))) {
        throw new UserInputError('This sign-up was changed after you started it. Ask for a new code.', { invalidArgs: ['code'] });
      }
      const profile = await Profile.findOneAndUpdate(
        { _id: pending._id, emailVerified: false, password: pending.password },
        { $set: { emailVerified: true }, $unset: { unverifiedExpiresAt: 1 } },
        { returnDocument: 'after' }
      );
      if (!profile) throw expired();
      const token = signToken(profile.name, profile.email, profile._id as unknown as string);
      return { token, profile };
    },

    requestPasswordReset: async (_p, { email }, context) => {
      enforceRateLimit(codeLimiter, context.ip);
      if (!emailCodesEnabled()) throw new UserInputError('Password reset by email is not available yet.');
      const normalizedEmail = String(email).trim().toLowerCase();
      const profile = await Profile.findOne({ email: normalizedEmail });
      // Note; Same answer whether or not the account exists (no enumeration).
      if (!profile || profile.isGuest || profile.emailVerified === false) return true;
      const issued = await issueCode(normalizedEmail, 'reset');
      if ('cooldownSeconds' in issued) return true;
      sendCode(normalizedEmail, 'reset', issued.code);
      return true;
    },

    resetPassword: async (_p, { email, code, password }, context) => {
      enforceRateLimit(codeLimiter, context.ip);
      if (password.length < PASSWORD_MIN_LENGTH || Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
        throw new UserInputError(`Password must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_BYTES} characters`, { invalidArgs: ['password'] });
      }
      const normalizedEmail = String(email).trim().toLowerCase();
      const result = await checkCode(normalizedEmail, 'reset', String(code));
      if (result !== 'ok') throw new UserInputError(codeErrorMessage(result), { invalidArgs: ['code'] });
      const profile = await Profile.findOne({ email: normalizedEmail });
      if (!profile || profile.isGuest) throw new UserInputError(codeErrorMessage('expired'));
      profile.password = password;
      profile.passwordChangedAt = new Date();
      await profile.save();
      const token = signToken(profile.name, profile.email, profile._id as unknown as string);
      return { token, profile };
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
      const token = signToken(profile.name, profile.email, profile._id as unknown as string, { notAfter: profile.expiresAt as Date, isGuest: true });
      return { token, profile };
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
          : { _id: profile._id },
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