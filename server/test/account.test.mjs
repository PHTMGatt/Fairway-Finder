// server/test/account.test.mjs: deleting an account, changing a password, signing out, and guess limits
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { dist, startTestDb, startGraphQL, LOGIN, ME } from './helpers.mjs';

const CHANGE = 'mutation($c: String!, $p: String!) { changePassword(currentPassword: $c, password: $p) { expiresAt } }';
const EVERYWHERE = 'mutation { signOutEverywhere { expiresAt } }';
const DELETE = 'mutation($p: String) { deleteAccount(password: $p) }';
const FORGOT = 'mutation($e: String!) { requestPasswordReset(email: $e) }';
const RESET = 'mutation($e: String!, $c: String!, $p: String!) { resetPassword(email: $e, code: $c, password: $p) { expiresAt } }';
const ADD_TRIP = 'mutation($n: String!) { addTrip(input: { name: $n, date: "2027-01-01", courseName: "Links" }) { _id } }';

let db, api, Profile, Trip, EmailCode, Invite, setTestMailer;
let people = 0;
const sent = [];

/** A fresh account per test: the limits per address last longer than one test. */
const person = async (extra = {}) => {
  people += 1;
  const who = { name: `Player ${people}`, email: `player${people}@example.com`, password: 'first-pass-1' };
  const { _id } = await Profile.create({ ...who, ...extra });
  const login = async (password = who.password) => api.gql(LOGIN, { email: who.email, password });
  return { ...who, _id, login, token: (await login()).session?.token };
};
const as = (token) => (query, variables = {}) => api.gql(query, variables, { token });
const signedOut = async (token) => (await as(token)(ME)).error?.extensions.code === 'UNAUTHENTICATED';

before(async () => {
  db = await startTestDb('ff_account');
  ({ default: Profile } = await dist('models/Profile.js'));
  ({ default: Trip } = await dist('models/Trip.js'));
  ({ default: EmailCode } = await dist('models/EmailCode.js'));
  ({ default: Invite } = await dist('models/Invite.js'));
  ({ setTestMailer } = await dist('utils/mailer.js'));
  await Promise.all([Profile, Trip, EmailCode, Invite].map((model) => model.init()));
  setTestMailer(async (message) => void sent.push(message));
  api = await startGraphQL();
});

after(async () => {
  setTestMailer?.(null);
  await api?.stop();
  await db?.stop();
});

beforeEach(() => { sent.length = 0; });

test('deleting an account removes everything stored about that person, and nothing of anyone else', async () => {
  const [ann, ben] = [await person(), await person()];
  for (const who of [ann, ben]) for (const n of ['One', 'Two']) await as(who.token)(ADD_TRIP, { n });
  // A trip from before trips had an owner, one whose link was lost, and a link to a trip that is gone.
  const legacy = await Trip.create({ name: 'Legacy', date: '2025-01-01' });
  await Trip.create({ name: 'Unlinked', date: '2025-01-01', owner: ann._id });
  await Profile.updateOne({ _id: ann._id }, { $push: { trips: { $each: [legacy._id, '64b000000000000000000099'] } } });
  await as(null)(FORGOT, { e: ann.email });
  await as(null)(FORGOT, { e: ben.email });
  const later = new Date(Date.now() + 60_000);
  await Invite.create([
    { codeHash: 'for-first', email: ann.email, expiresAt: later },
    { codeHash: 'used-by-first', usedBy: ann._id, usedAt: new Date(), expiresAt: later },
    { codeHash: 'for-second', email: ben.email, expiresAt: later },
  ]);

  const result = await as(ann.token)(DELETE, { p: ann.password });
  assert.equal(result.error, null);
  assert.equal(result.data.deleteAccount, true);
  assert.deepEqual(result.session, { cleared: true });

  // Every collection there is, so one that is added later is checked too.
  const { default: mongoose } = await import('mongoose');
  for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
    const left = JSON.stringify(await mongoose.connection.db.collection(name).find().toArray());
    for (const trace of [ann.email, String(ann._id), ann.name, 'Legacy', 'Unlinked']) {
      assert.ok(!left.includes(trace), `${name} still has "${trace}"`);
    }
  }
  assert.equal(await Trip.countDocuments({ owner: ben._id }), 2);
  assert.equal(await EmailCode.countDocuments({ email: ben.email }), 1);
  assert.equal(await Invite.countDocuments({ codeHash: 'for-second' }), 1);
  assert.equal((await as(ben.token)(ME)).error, null);

  assert.ok(await signedOut(ann.token), 'the old login is dead');
  assert.equal((await ann.login()).error.message, 'Invalid email or password');
});

test('deleting needs the right password', async () => {
  const ann = await person();
  for (const p of ['wrong-pass-1', '', null]) {
    const refused = await as(ann.token)(DELETE, { p });
    assert.equal(refused.error?.message, 'That is not your current password');
    assert.equal(refused.session, null);
  }
  assert.ok(await Profile.exists({ _id: ann._id }));
});

test('a guest can delete the demo without a password', async () => {
  const guest = await api.gql('mutation { startGuestSession { profile { _id } } }');
  const { _id } = guest.data.startGuestSession.profile;
  const { trips } = await Profile.findById(_id).lean();
  assert.equal(trips.length, 1);
  assert.equal((await as(guest.session.token)(DELETE)).error, null);
  assert.equal(await Profile.exists({ _id }), null);
  assert.equal(await Trip.countDocuments({ _id: { $in: trips } }), 0);
});

test('a trip saved while the account is being deleted is not left behind', async (t) => {
  const ann = await person();
  const { deleteAccount } = await dist('utils/deleteAccount.js');
  // The step right after the first sweep of trips: another phone saves one now.
  let saved = 0;
  const step = EmailCode.deleteMany.bind(EmailCode);
  t.mock.method(EmailCode, 'deleteMany', async (...args) => {
    saved = (await as(ann.token)(ADD_TRIP, { n: 'Late' })).data.addTrip ? await Trip.countDocuments({ owner: ann._id }) : 0;
    return step(...args);
  });
  await deleteAccount(await Profile.findById(ann._id));
  assert.equal(saved, 1, 'the trip was really saved in between');
  assert.equal(await Profile.exists({ _id: ann._id }), null);
  assert.equal(await Trip.countDocuments({ owner: ann._id }), 0);
});

test('a login that is renewed while the password changes does not survive it', async (t) => {
  const ann = await person();
  await as(null)(FORGOT, { e: ann.email });
  const c = /\d{6}/.exec(sent[0].text)[0];
  // A stolen login renews itself during the slow hash of the new password.
  const hash = bcrypt.hash.bind(bcrypt);
  let renewed;
  t.mock.method(bcrypt, 'hash', async (...args) => {
    renewed ??= (await as(ann.token)(EVERYWHERE)).session?.token;
    return hash(...args);
  });
  const reset = await as(null)(RESET, { e: ann.email, c, p: 'second-pass-2' });
  assert.equal(reset.error, null);
  assert.ok(renewed, 'it was renewed in between');
  assert.ok(await signedOut(renewed));
  assert.equal(await signedOut(reset.session.token), false);
});

test('changing the password signs out every other device and keeps this one', async () => {
  const ann = await person();
  const phone = (await ann.login()).session.token;
  assert.equal((await as(ann.token)(CHANGE, { c: 'wrong-pass-1', p: 'second-pass-2' })).error.message, 'That is not your current password');
  const changed = await as(ann.token)(CHANGE, { c: ann.password, p: 'second-pass-2' });
  assert.equal(changed.error, null);
  assert.ok(await signedOut(phone));
  assert.ok(await signedOut(ann.token));
  assert.equal(await signedOut(changed.session.token), false);
  assert.ok((await ann.login()).error);
  assert.equal((await ann.login('second-pass-2')).error, null);
});

test('sign out everywhere ends the other logins; plain sign out clears this cookie', async () => {
  const ann = await person();
  const phone = (await ann.login()).session.token;
  const here = await as(ann.token)(EVERYWHERE);
  assert.ok(await signedOut(phone));
  assert.equal(await signedOut(here.session.token), false);
  assert.deepEqual((await as(here.session.token)('mutation { logout }')).session, { cleared: true });
});

test('a token from before sessions had a version still works until it is signed out', async () => {
  const ann = await person();
  const { default: jwt } = await import('jsonwebtoken');
  const { sessionVersion: _dropped, ...data } = jwt.decode(ann.token).data;
  const old = jwt.sign({ data }, process.env.JWT_SECRET_KEY, { expiresIn: '1h' });
  assert.equal(await signedOut(old), false);
  await as(ann.token)(EVERYWHERE);
  assert.ok(await signedOut(old));
});

test('60 wrong passwords an hour per address, whatever the device; right ones do not count', async () => {
  const ann = await person();
  for (let i = 0; i < 12; i += 1) assert.equal((await ann.login()).error, null, `right password ${i + 1}`);
  for (const email of [ann.email, 'nobody-here@example.com']) {
    const codes = [];
    for (let i = 0; i < 61; i += 1) codes.push((await api.gql(LOGIN, { email, password: 'wrong-pass-1' })).error.extensions.code);
    assert.equal(codes.indexOf('RATE_LIMITED'), 60, email);
  }
  assert.equal((await ann.login()).error.extensions.code, 'RATE_LIMITED');
  assert.equal(await signedOut(ann.token), false, 'devices that are signed in keep working');
});

test('guesses sent at the same moment do not get past the limit', async () => {
  const ann = await person();
  const all = await Promise.all(Array.from({ length: 70 }, () => ann.login('wrong-pass-1')));
  assert.equal(all.filter(({ error }) => error.message === 'Invalid email or password').length, 60);
});

test('one device cannot use up the budget of an address', async () => {
  const { enforceRateLimit, passwordPerAddress, passwordPerDevice, codesPerAddress, codesPerDevice } = await dist('utils/rateLimit.js');
  const tries = (small, all, device, address) => {
    let n = 0;
    try { for (; n < 100; n += 1) { enforceRateLimit(small, `${device} ${address}`); enforceRateLimit(all, address); } } catch { /* full */ }
    return n;
  };
  assert.equal(tries(passwordPerDevice, passwordPerAddress, '10.0.0.1', 'one@example.com'), 10);
  assert.equal(tries(passwordPerDevice, passwordPerAddress, '10.0.0.2', 'one@example.com'), 10, 'another device still can');
  assert.equal(tries(codesPerDevice, codesPerAddress, '10.0.0.1', 'one@example.com'), 8);
  assert.equal(tries(codesPerDevice, codesPerAddress, '10.0.0.2', 'one@example.com'), 8);
  assert.equal(tries(codesPerDevice, codesPerAddress, '10.0.0.3', 'one@example.com'), 4, '20 a day for the address');
});

test('20 codes a day per address, only counting the ones that are made', async () => {
  const ann = await person();
  for (const e of [ann.email, 'nobody-codes@example.com']) {
    const answers = [];
    for (let i = 0; i < 21; i += 1) {
      answers.push((await as(null)(FORGOT, { e })).error?.extensions.code ?? 'ok');
      answers.push((await as(null)(FORGOT, { e })).error?.extensions.code ?? 'ok'); // within the minute: no code, no cost
      await EmailCode.updateMany({ email: e }, { $set: { sentAt: new Date(Date.now() - 61_000) } });
    }
    assert.equal(answers.indexOf('RATE_LIMITED'), 40, e);
  }
  assert.equal(sent.length, 20);
});

test('a wrong reset code gives the same answer whether or not the address has an account', async () => {
  const ann = await person();
  const pending = await person({ emailVerified: false, unverifiedExpiresAt: new Date(Date.now() + 60_000) });
  const answers = [];
  for (const e of [ann.email, pending.email, 'nobody-reset@example.com']) {
    assert.equal((await as(null)(FORGOT, { e })).data.requestPasswordReset, true);
    const tries = [];
    for (let i = 0; i < 6; i += 1) tries.push((await as(null)(RESET, { e, c: 'abcdef', p: 'second-pass-2' })).error.message);
    for (let i = 0; i < 6; i += 1) tries.push((await as(null)(RESET, { e, c: '000000', p: 'second-pass-2' })).error.message);
    answers.push(tries);
  }
  assert.deepEqual(answers[1], answers[0]);
  assert.deepEqual(answers[2], answers[0]);
  assert.equal(new Set(answers[0]).size, 1);
  assert.deepEqual(sent.map(({ to }) => to), [ann.email]);
});

test('a reset code cannot switch on a sign-up that was never verified', async () => {
  const pending = await person({ emailVerified: false, unverifiedExpiresAt: new Date(Date.now() + 60_000) });
  const { issueCode } = await dist('utils/emailCodes.js');
  const { code } = await issueCode(pending.email, 'reset');
  const result = await as(null)(RESET, { e: pending.email, c: code, p: 'second-pass-2' });
  assert.match(result.error.message, /wrong or expired/);
  assert.equal(result.session, null);
});

test('the reset code is not in the subject line', async () => {
  const ann = await person();
  await as(null)(FORGOT, { e: ann.email });
  assert.doesNotMatch(sent[0].subject, /\d/);
  assert.match(sent[0].text, /\d{6}/);
});

test('passwords are stored at strength 12, and older ones move up at the next login', async () => {
  const ann = await person();
  const stored = async () => (await Profile.findById(ann._id).select('+password').lean()).password;
  assert.equal(bcrypt.getRounds(await stored()), 12);
  await Profile.updateOne({ _id: ann._id }, { $set: { password: await bcrypt.hash(ann.password, 10) } });
  assert.ok((await ann.login('wrong-pass-1')).error);
  assert.equal(bcrypt.getRounds(await stored()), 10);
  assert.equal((await ann.login()).error, null);
  assert.equal(bcrypt.getRounds(await stored()), 12);
  assert.equal((await ann.login()).error, null);
});

test('easy passwords are refused everywhere a password is chosen', async () => {
  const ann = await person();
  for (const p of ['password123', 'QWERTY123', ann.email, ann.name]) {
    assert.match((await as(ann.token)(CHANGE, { c: ann.password, p })).error.message, /too easy to guess/, p);
  }
  const input = { name: 'Newcomer', email: 'newcomer@example.com', password: 'password1' };
  assert.match((await as(null)('mutation($i: SignupInput!) { requestSignupCode(input: $i) }', { i: input })).error.message, /too easy/);
  assert.match((await as(null)(RESET, { e: ann.email, c: '123456', p: 'letmein123' })).error.message, /too easy/);
});

test('an account holds at most 500 trips', async () => {
  const ann = await person();
  await Profile.updateOne({ _id: ann._id }, { $set: { trips: Array.from({ length: 500 }, (_, i) => i.toString(16).padStart(24, '0')) } });
  assert.match((await as(ann.token)(ADD_TRIP, { n: 'One more' })).error.message, /at most 500 trips/);
  assert.equal(await Trip.countDocuments({ owner: ann._id }), 0);
});
