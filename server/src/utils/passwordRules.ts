// server/src/utils/passwordRules.ts
// Rules for a new password, the same for sign-up, reset and change.
import { UserInputError } from './errors.js';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72; // bcrypt ignores everything after this

// The ones tried first in every attack (8 characters and up; shorter ones are refused anyway).
const COMMON = new Set(
  `password password1 password12 password123 password1234 passw0rd p@ssword p@ssw0rd 12345678 123456789 1234567890
  123123123 11111111 00000000 87654321 987654321 qwertyui qwertyuiop qwerty123 qwerty1234 1q2w3e4r 1q2w3e4r5t 1qaz2wsx
  zaq12wsx asdfghjkl iloveyou iloveyou1 sunshine princess football baseball basketball superman batman123 trustno1
  letmein1 letmein123 welcome1 welcome123 admin123 administrator changeme abc12345 abcd1234 a1b2c3d4 michael1 jennifer
  starwars whatever computer internet samsung1 golfgolf golfer123 fairway1 fairway123 fairwayfinder`.split(/\s+/)
);

export const checkNewPassword = (password: string, { email, name }: { email?: string; name?: string } = {}) => {
  const refuse = (message: string) => { throw new UserInputError(message, { invalidArgs: ['password'] }); };
  if (password.length < PASSWORD_MIN_LENGTH || Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    refuse(`Password must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_BYTES} characters`);
  }
  const plain = password.trim().toLowerCase();
  const own = [email, email?.split('@')[0], name].map((text) => text?.trim().toLowerCase());
  if (COMMON.has(plain) || own.includes(plain)) refuse('That password is too easy to guess. Pick another one.');
};
