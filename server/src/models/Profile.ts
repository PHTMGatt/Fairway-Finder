// server/src/models/Profile.ts
import { Schema, model, Document, Types } from 'mongoose';
import bcrypt from 'bcrypt';

// Note; Work per password hash. Older accounts have 10 and move up at their next login.
export const PASSWORD_ROUNDS = 12;

export interface ProfileDoc extends Document {
  name: string;
  email: string;
  password: string;
  passwordChangedAt?: Date;
  sessionVersion?: number;
  trips: Types.ObjectId[];
  handicap?: number;
  isGuest?: boolean;
  expiresAt?: Date;
  emailVerified?: boolean;
  pendingName?: string;
  unverifiedExpiresAt?: Date;
  isCorrectPassword(candidatePassword: string): Promise<boolean>;
}

const profileSchema = new Schema<ProfileDoc>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/.+@.+\..+/, 'Must match a valid email address'],
    },
    password: {
      type: String,
      required: true,
      minlength: 5,
      select: false,
    },
    // Note; Set by a password reset; logins from before it stop working.
    passwordChangedAt: {
      type: Date,
    },
    // Note; Every login carries this number; raising it signs out all devices.
    sessionVersion: {
      type: Number,
    },
    trips: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Trip',
      },
    ],
    handicap: {
      type: Number,
      default: null,
    },
    // Note; Guest Demo fields. No defaults on purpose: permanent accounts never store them.
    isGuest: {
      type: Boolean,
    },
    expiresAt: {
      type: Date,
    },
    // Note; Email-code sign-ups start false and become true after the code is entered.
    // Older invite-based accounts have no value and are treated as verified.
    emailVerified: {
      type: Boolean,
    },
    unverifiedExpiresAt: {
      type: Date,
    },
    // Note; The username an unfinished sign-up asked for. `name` holds a placeholder until the code
    // is entered: a reserved name would tell a stranger that the address had no account.
    pendingName: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: false,
      getters: true,
    },
    toObject: {
      virtuals: false,
      getters: true,
    },
  }
);

// Note; TTL index: MongoDB deletes a guest profile once expiresAt passes. The partial filter
// means only isGuest documents are ever considered, so a permanent account can't be
// deleted even if it somehow ends up with an expiresAt.
profileSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { isGuest: true } }
);

// Note; Unverified sign-ups that never enter their code are removed after a day.
// Partial filter: only emailVerified === false documents are ever considered.
profileSchema.index(
  { unverifiedExpiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { emailVerified: false } }
);

profileSchema.pre<ProfileDoc>('save', async function () {
  if (this.isNew || this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, PASSWORD_ROUNDS);
  }
});

profileSchema.methods.isCorrectPassword = function (
  candidatePassword: string
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

const Profile = model<ProfileDoc>('Profile', profileSchema);
export default Profile;
