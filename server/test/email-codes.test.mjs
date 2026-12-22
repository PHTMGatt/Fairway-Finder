// server/test/email-codes.test.mjs: email-code sign-up and password reset (in-memory MongoDB, captured mail)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { dist, startTestDb, startGraphQL, LOGIN } from './helpers.mjs';

let db, api, Profile, EmailCode, setTestMailer;
let outbox = [];
let ipCounter = 0;
// Fresh IP per call so the per-IP limiters never interfere with these flows.
const call = (query, variables) => api.gql(query, variables, { ip: `10.9.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}` });
const lastCode = (to) => {
  const mail = [...outbox].reverse().find((m) => m.to === to);
  return mail?.text.match(/\b(\d{6})\b/)?.[1];
};

const REQUEST = `mutation($input: SignupInput!) { requestSignupCode(input: $input) }`;
const VERIFY = `mutation($e: String!, $c: String!, $p: String!) { verifyEmail(email: $e, code: $c, password: $p) { expiresAt profile { email } } }`;
const FORGOT = `mutation($e: String!) { requestPasswordReset(email: $e) }`;
const RESET = `mutation($e: String!, $c: String!, $p: String!) { resetPassword(email: $e, code: $c, password: $p) { expiresAt } }`;

before(async () => {
  db = await startTestDb('ff_email_codes');
  ({ default: Profile } = await dist('models/Profile.js'));
  ({ default: EmailCode } = await dist('models/EmailCode.js'));
  ({ setTestMailer } = await dist('utils/mailer.js'));
  await Promise.all([Profile.init(), EmailCode.init()]);
  setTestMailer(async (message) => {
    outbox.push(message);
  });
  api = await startGraphQL();
});

after(async () => {
  setTestMailer(null);
  await api?.stop();
  await db?.stop();
});

beforeEach(() => {
  outbox = [];
});

test('authOptions reports email codes when a mailer is configured', async () => {
  const r = await call(`{ authOptions { emailCodes } }`);
  assert.equal(r.data.authOptions.emailCodes, true);
});

test('sign-up: code emailed, login blocked until verified, wrong codes lock out, right code logs in', async () => {
  const email = 'mom@example.com';
  assert.equal((await call(REQUEST, { input: { name: 'GolfMom', email, password: 'birdie1234' } })).data.requestSignupCode, true);
  const code = lastCode(email);
  assert.match(code, /^\d{6}$/);
  assert.equal(await EmailCode.countDocuments({ email }), 1);
  const stored = await EmailCode.findOne({ email }).lean();
  assert.notEqual(stored.codeHash, code, 'only a hash is stored');

  const blocked = await call(LOGIN, { email, password: 'birdie1234' });
  assert.equal(blocked.error.message, 'Invalid email or password');

  const wrong = code === '000000' ? '111111' : '000000';
  const first = await call(VERIFY, { e: email, c: wrong, p: 'birdie1234' });
  assert.match(first.error.message, /wrong or expired/);

  const ok = await call(VERIFY, { e: email, c: code, p: 'birdie1234' });
  assert.equal(ok.error, null);
  assert.ok(ok.session?.token);
  assert.equal(await EmailCode.countDocuments({ email }), 0, 'code consumed');

  const login = await call(LOGIN, { email, password: 'birdie1234' });
  assert.equal(login.error, null);
  const profile = await Profile.findOne({ email }).lean();
  assert.equal(profile.emailVerified, true);
  assert.equal(profile.unverifiedExpiresAt, undefined);
});

test('five wrong codes lock the code; resend is rate limited for 60 seconds', async () => {
  const email = 'locked@example.com';
  await call(REQUEST, { input: { name: 'Locked', email, password: 'birdie1234' } });
  const code = lastCode(email);
  const wrong = code === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i += 1) await call(VERIFY, { e: email, c: wrong, p: 'birdie1234' });
  const after5 = await call(VERIFY, { e: email, c: code, p: 'birdie1234' });
  assert.match(after5.error?.message, /wrong or expired/, 'the right code is refused too');

  const again = await call(REQUEST, { input: { name: 'Locked', email, password: 'birdie1234' } });
  assert.match(again.error.message, /Wait \d+ seconds/);
});

test('signing up with an already-registered email answers the same and sends nothing', async () => {
  await Profile.create({ name: 'Existing', email: 'taken@example.com', password: 'whatever123' });
  const r = await call(REQUEST, { input: { name: 'Someone', email: 'taken@example.com', password: 'birdie1234' } });
  assert.equal(r.data.requestSignupCode, true);
  assert.equal(outbox.length, 0);
  const stillOld = await Profile.findOne({ email: 'taken@example.com' }).lean();
  assert.equal(stillOld.name, 'Existing');
});

test('password reset: unknown email looks identical; real account gets a code and a new password', async () => {
  assert.equal((await call(FORGOT, { e: 'nobody@example.com' })).data.requestPasswordReset, true);
  assert.equal(outbox.length, 0);

  await Profile.create({ name: 'Resetter', email: 'reset@example.com', password: 'oldpass123' });
  assert.equal((await call(FORGOT, { e: 'reset@example.com' })).data.requestPasswordReset, true);
  const code = lastCode('reset@example.com');
  assert.match(code, /^\d{6}$/);

  const shortPw = await call(RESET, { e: 'reset@example.com', c: code, p: 'short' });
  assert.match(shortPw.error.message, /Password must be/);

  const done = await call(RESET, { e: 'reset@example.com', c: code, p: 'newpass456' });
  assert.equal(done.error, null);
  assert.equal((await call(LOGIN, { email: 'reset@example.com', password: 'oldpass123' })).error.message, 'Invalid email or password');
  assert.equal((await call(LOGIN, { email: 'reset@example.com', password: 'newpass456' })).error, null);

  const reused = await call(RESET, { e: 'reset@example.com', c: code, p: 'another789' });
  assert.ok(reused.error, 'a used code cannot be reused');
});

test('a password reset signs out every login from before it', async () => {
  const email = 'stolen@example.com';
  const me = (token) => api.gql(`{ me { email } }`, {}, { token });
  await Profile.create({ name: 'Stolen', email, password: 'oldpass123' });
  const { signToken } = await dist('utils/auth.js');
  const { default: jwt } = await import('jsonwebtoken');
  const { _id } = await Profile.findOne({ email });
  // A login from a minute ago (a real one would share the reset's second in this test).
  const old = jwt.decode(signToken('Stolen', email, String(_id)));
  const stolen = jwt.sign({ ...old, iat: old.iat - 60 }, process.env.JWT_SECRET_KEY);
  assert.equal((await me(stolen)).data.me.email, email);

  await call(FORGOT, { e: email });
  const reset = await call(RESET, { e: email, c: lastCode(email), p: 'newpass456' });
  assert.equal((await me(stolen)).error.extensions.code, 'UNAUTHENTICATED');
  assert.equal((await me(reset.session?.token)).data.me.email, email, 'the new login works');
});

test('the reset answer does not wait for the mail server, or fail with it', async () => {
  await Profile.create({ name: 'Slowmail', email: 'slow@example.com', password: 'oldpass123' });
  const capture = async (message) => void outbox.push(message);
  const originalError = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args.join(' '));
  let fail;
  setTestMailer(() => new Promise((_, reject) => { fail = () => reject(new Error('smtp down')); }));
  try {
    assert.equal((await call(FORGOT, { e: 'slow@example.com' })).data.requestPasswordReset, true);
    fail();
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(logged, ['Could not send a reset code: smtp down'], 'no address or code in the log');
  } finally {
    console.error = originalError;
    setTestMailer(capture);
  }
});

test('a sign-up code cannot be used as a reset code', async () => {
  const email = 'cross@example.com';
  await call(REQUEST, { input: { name: 'Cross', email, password: 'birdie1234' } });
  const signupCode = lastCode(email);
  const r = await call(RESET, { e: email, c: signupCode, p: 'hijacked123' });
  assert.ok(r.error);
});

test('issuing a code refuses to run without JWT_SECRET_KEY (no hard-coded fallback)', async () => {
  const { issueCode } = await dist('utils/emailCodes.js');
  const saved = process.env.JWT_SECRET_KEY;
  delete process.env.JWT_SECRET_KEY;
  try {
    await assert.rejects(issueCode('nosecret@example.com', 'signup'), /JWT_SECRET_KEY is not configured/);
  } finally {
    process.env.JWT_SECRET_KEY = saved;
  }
});

test('a code only finishes the sign-up it was asked for: someone else\'s password never gets in', async () => {
  const email = 'victim@example.com';
  const mine = { name: 'Victim', email, password: 'my-own-pass1' };
  await call(REQUEST, { input: mine });
  // A minute later a stranger signs up with the same address, which emails the owner a newer code.
  await EmailCode.updateOne({ email }, { $set: { sentAt: new Date(Date.now() - 61_000) } });
  await call(REQUEST, { input: { name: 'Stranger', email, password: 'stranger-pass1' } });
  const tricked = await call(VERIFY, { e: email, c: lastCode(email), p: mine.password });
  assert.match(tricked.error?.message ?? 'no error', /Ask for a new code/);
  assert.equal((await Profile.findOne({ email }).lean()).emailVerified, false);

  // Asking again puts the owner's own details back, and that code works.
  await call(REQUEST, { input: mine });
  const ok = await call(VERIFY, { e: email, c: lastCode(email), p: mine.password });
  assert.equal(ok.error, null);
  assert.equal((await call(LOGIN, { email, password: mine.password })).error, null);
  assert.ok((await call(LOGIN, { email, password: 'stranger-pass1' })).error);
});

test('sign-up answers do not reveal which addresses have an account', async () => {
  await Profile.create({ name: 'KnownName', email: 'member@example.com', password: 'whatever123' });
  const ask = async (name, email) => {
    const r = await call(REQUEST, { input: { name, email, password: 'birdie1234' } });
    return r.error?.message.replace(/\d+/, 'N') ?? r.data.requestSignupCode;
  };
  // A name that is taken gets the same answer for both addresses...
  assert.equal(await ask('KnownName', 'member@example.com'), await ask('KnownName', 'stranger@example.com'));
  // ...and so does asking twice in a row.
  assert.equal(await ask('NewName1', 'member@example.com'), await ask('NewName2', 'stranger@example.com'));
  assert.equal(await ask('NewName1', 'member@example.com'), await ask('NewName2', 'stranger@example.com'));
  // Trying the password just chosen, or asking for the same name again, tells nothing either.
  const tryLogin = async (email) => (await call(LOGIN, { email, password: 'birdie1234' })).error.message;
  assert.equal(await tryLogin('member@example.com'), await tryLogin('stranger@example.com'));
  assert.equal(await ask('NewName1', 'third@example.com'), await ask('NewName2', 'fourth@example.com'));
});

test('two people can ask for one username; the first to finish gets it', async () => {
  const [a, b] = ['first@example.com', 'second@example.com'];
  for (const email of [a, b]) assert.equal((await call(REQUEST, { input: { name: 'SameName', email, password: 'birdie1234' } })).error, null);
  assert.equal((await call(VERIFY, { e: b, c: lastCode(b), p: 'birdie1234' })).error, null);
  assert.match((await call(VERIFY, { e: a, c: lastCode(a), p: 'birdie1234' })).error.message, /username was just taken/);
  const kept = await Profile.findOne({ email: b }).lean();
  assert.equal(kept.name, 'SameName');
  assert.ok(!('pendingName' in kept));
});
