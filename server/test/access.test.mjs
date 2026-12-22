// server/test/access.test.mjs: nobody reaches another person's account, trips or places.
// Every query and mutation in the schema must have a row here; a new one fails the first test until it does.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { buildSchema } from 'graphql';
import { dist, startTestDb, startGraphQL, LOGIN } from './helpers.mjs';

const ALICE = { name: 'Alice', email: 'alice@example.com', password: 'alice-pass-1' };
const BOB = { name: 'Bob', email: 'bob@example.com', password: 'bob-pass-22' };
const MISSING = '64b000000000000000000099';
const TRIP_FIELDS = '{ _id name date handicap courses { name address location { lat lng } } players { name total } }';

let db, api, Profile, Trip, EmailCode, typeDefs, setTestMailer;
let alice, bob, guest; // { id, token }
let ids; // Alice's trip and course

const onTrip = (field, args, vars, extra = {}) => ({
  kind: 'trip',
  query: `mutation($t: ID!${vars ? `, ${vars}` : ''}) { ${field}(tripId: $t${args ? `, ${args}` : ''}) ${TRIP_FIELDS} }`,
  variables: () => ({ t: ids.trip, ...(typeof extra === 'function' ? extra() : extra) }),
});

// trip:   takes a trip id. Anyone but the owner gets "Trip not found".
// own:    works on whoever is logged in. `mustFail` when it is called with someone else's secret.
// public: works without a login. Must not sign in as Alice or change her data.
const OPERATIONS = {
  Query: {
    authOptions: { kind: 'public', query: '{ authOptions { emailCodes } }' },
    me: { kind: 'own', query: `{ me { _id name email trips ${TRIP_FIELDS} } }` },
    trips: { kind: 'own', query: `{ trips ${TRIP_FIELDS} }` },
    trip: { kind: 'trip', query: `query($t: ID!) { trip(id: $t) ${TRIP_FIELDS} }`, variables: () => ({ t: ids.trip }) },
  },
  Mutation: {
    addProfile: {
      kind: 'public',
      query: 'mutation($i: ProfileInput!) { addProfile(input: $i) { profile { _id email } } }',
      variables: () => ({ i: { ...ALICE, password: 'mallory-pass', inviteCode: 'NOPE' } }),
    },
    requestSignupCode: {
      kind: 'public',
      query: 'mutation($i: SignupInput!) { requestSignupCode(input: $i) }',
      variables: () => ({ i: { name: 'Mallory', email: ALICE.email, password: 'mallory-pass' } }),
    },
    verifyEmail: {
      kind: 'public',
      query: 'mutation($e: String!) { verifyEmail(email: $e, code: "000000", password: "mallory-pass") { profile { _id } } }',
      variables: () => ({ e: ALICE.email }),
    },
    requestPasswordReset: {
      kind: 'public',
      query: 'mutation($e: String!) { requestPasswordReset(email: $e) }',
      variables: () => ({ e: ALICE.email }),
    },
    resetPassword: {
      kind: 'public',
      query: 'mutation($e: String!) { resetPassword(email: $e, code: "000000", password: "mallory-pass") { profile { _id } } }',
      variables: () => ({ e: ALICE.email }),
    },
    login: { kind: 'public', query: LOGIN, variables: () => ({ email: ALICE.email, password: 'mallory-pass' }) },
    startGuestSession: { kind: 'public', query: 'mutation { startGuestSession { profile { _id email } } }' },
    logout: { kind: 'public', query: 'mutation { logout }' },
    changePassword: {
      kind: 'own',
      mustFail: true,
      query: 'mutation($p: String!) { changePassword(currentPassword: $p, password: "mallory-pass") { profile { _id } } }',
      variables: () => ({ p: ALICE.password }),
    },
    signOutEverywhere: { kind: 'own', query: 'mutation { signOutEverywhere { profile { _id email } } }' },
    deleteAccount: { kind: 'own', guestGone: true, mustFail: true, query: 'mutation($p: String) { deleteAccount(password: $p) }', variables: () => ({ p: ALICE.password }) },
    resetGuestDemo: { kind: 'own', query: `mutation { resetGuestDemo { _id email trips ${TRIP_FIELDS} } }` },
    addTrip: {
      kind: 'own',
      query: `mutation { addTrip(input: { name: "Mine", date: "2027-01-02", courseName: "Links" }) ${TRIP_FIELDS} }`,
    },
    deleteTrip: onTrip('deleteTrip'),
    addCourseToTrip: onTrip('addCourseToTrip', 'courseName: "Mallory Links"'),
    removeCourseFromTrip: onTrip('removeCourseFromTrip', 'courseId: $c', '$c: ID!', () => ({ c: ids.course })),
    addPlayer: onTrip('addPlayer', 'name: "Mallory"'),
    removePlayer: onTrip('removePlayer', 'name: "Zelda Q"'),
    updateScore: onTrip('updateScore', 'player: "Zelda Q", hole: 1, score: 9'),
    updateTripHandicap: onTrip('updateTripHandicap', 'handicap: 30'),
    updatePlayerHandicap: onTrip('updatePlayerHandicap', 'name: "Zelda Q", handicap: 30'),
  },
};
const rows = Object.values(OPERATIONS).flatMap((group) => Object.entries(group));
const run = (row, who) => api.gql(row.query, row.variables?.() ?? {}, { token: who?.token });

const aliceData = async () =>
  JSON.stringify([
    await Profile.findById(alice.id).select('+password').lean(),
    await Trip.find({ $or: [{ owner: alice.id }, { _id: ids.trip }] }).sort('_id').lean(),
  ]);
// Alice's address is not in the list: a caller may get back the one they typed themselves.
const revealsAlice = (result) =>
  [ids.trip, ids.course, 'Secret Pines', '12 Hidden Lane', 'Zelda Q'].filter((text) => JSON.stringify([result.data, result.error]).includes(text));

before(async () => {
  db = await startTestDb('ff_access');
  ({ default: Profile } = await dist('models/Profile.js'));
  ({ default: Trip } = await dist('models/Trip.js'));
  ({ default: EmailCode } = await dist('models/EmailCode.js'));
  ({ typeDefs } = await dist('schemas/index.js'));
  ({ setTestMailer } = await dist('utils/mailer.js'));
  await Promise.all([Profile.init(), Trip.init(), EmailCode.init()]);
  setTestMailer(async () => {});
  api = await startGraphQL();
});

after(async () => {
  setTestMailer?.(null);
  await api?.stop();
  await db?.stop();
});

beforeEach(async () => {
  await Promise.all([Profile.deleteMany({}), Trip.deleteMany({}), EmailCode.deleteMany({})]);
  const signIn = async (person) => {
    const { _id } = await Profile.create(person);
    const { session } = await api.gql(LOGIN, person);
    return { id: String(_id), token: session.token };
  };
  alice = await signIn(ALICE);
  bob = await signIn(BOB);
  const started = await api.gql('mutation { startGuestSession { profile { _id } } }');
  guest = { id: started.data.startGuestSession.profile._id, token: started.session.token };

  const course = { name: 'Secret Pines', address: '12 Hidden Lane', location: { lat: 42.1, lng: -83.2 } };
  const added = await api.gql(
    'mutation($i: TripInput!) { addTrip(input: $i) { _id courses { _id } } }',
    { i: { name: 'Alice trip', date: '2027-01-01', course } },
    { token: alice.token }
  );
  ids = { trip: added.data.addTrip._id, course: added.data.addTrip.courses[0]._id };
  await api.gql('mutation($t: ID!) { addPlayer(tripId: $t, name: "Zelda Q") { _id } }', { t: ids.trip }, { token: alice.token });
});

test('every query and mutation in the schema is covered here', () => {
  const schema = buildSchema(typeDefs);
  for (const [group, type] of [['Query', schema.getQueryType()], ['Mutation', schema.getMutationType()]]) {
    assert.deepEqual(Object.keys(OPERATIONS[group]).sort(), Object.keys(type.getFields()).sort(), group);
  }
  assert.equal(schema.getSubscriptionType(), undefined);
});

for (const [name, row] of rows) {
  test(`${name}: a stranger, another user and a guest can't reach Alice's data`, async () => {
    const untouched = await aliceData();
    for (const [label, who] of [['stranger', null], ['Bob', bob], ['guest', guest]]) {
      const result = await run(row, who);
      assert.deepEqual(revealsAlice(result), [], `${label} sees nothing of Alice's`);
      assert.equal(await aliceData(), untouched, `${label} changes nothing of Alice's`);
      if (result.session?.token) {
        const me = await api.gql('{ me { _id } }', {}, { token: result.session.token });
        assert.notEqual(me.data.me._id, alice.id, `${label} is not signed in as Alice`);
      }

      if (row.kind === 'public') continue;
      if (!who) assert.equal(result.error?.extensions.code, 'UNAUTHENTICATED', 'needs a login');
      else if (row.kind === 'trip') assert.equal(result.error?.message, 'Trip not found', label);
      else if (row.mustFail && who === bob) assert.equal(result.error?.message, 'That is not your current password');
    }
  });

  if (row.kind === 'public') continue;
  test(`${name}: a login that was signed out no longer works`, async () => {
    await api.gql('mutation { signOutEverywhere { expiresAt } }', {}, { token: alice.token });
    const untouched = await aliceData();
    const result = await run(row, alice);
    assert.equal(result.error?.extensions.code, 'UNAUTHENTICATED');
    assert.equal(await aliceData(), untouched);
  });
}

test('the same calls do work for Alice, so the refusals above are about ownership', async () => {
  for (const [name, row] of rows.filter(([, { kind }]) => kind === 'trip')) {
    if (name === 'deleteTrip') continue;
    assert.equal((await run(row, alice)).error, null, name);
    if (name === 'removePlayer') await Trip.updateOne({ _id: ids.trip }, { $push: { players: { name: 'Zelda Q' } } });
  }
  assert.equal((await run(OPERATIONS.Mutation.deleteTrip, alice)).error, null);
});

test("a missing trip gets the same answer as someone else's", async () => {
  const { query } = OPERATIONS.Query.trip;
  for (const t of [ids.trip, MISSING, 'not-an-id', '{"$ne":null}']) {
    assert.equal((await api.gql(query, { t }, { token: bob.token })).error?.message, 'Trip not found', t);
  }
});

test("a guest's data is closed to other guests and to real accounts", async () => {
  const [seeded] = (await Profile.findById(guest.id).lean()).trips;
  const other = await api.gql('mutation { startGuestSession { expiresAt } }');
  for (const token of [bob.token, other.session.token]) {
    assert.equal((await api.gql(OPERATIONS.Query.trip.query, { t: String(seeded) }, { token })).error?.message, 'Trip not found');
  }
});

test('a guest cannot use a password, and the demo reset is closed to real accounts', async () => {
  assert.equal((await run(OPERATIONS.Mutation.changePassword, guest)).error?.message, 'A guest has no password');
  assert.match((await run(OPERATIONS.Mutation.resetGuestDemo, bob)).error.message, /only available in Demo Mode/);
});

test('private fields are not in the schema at all', () => {
  const profile = Object.keys(buildSchema(typeDefs).getType('Profile').getFields());
  assert.deepEqual(profile.sort(), ['_id', 'email', 'expiresAt', 'isGuest', 'name', 'trips']);
  assert.deepEqual(Object.keys(buildSchema(typeDefs).getType('Auth').getFields()).sort(), ['expiresAt', 'profile']);
});
