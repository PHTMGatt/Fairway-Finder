import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Auth, { readSession } from './auth';

const HOUR = 60 * 60 * 1000;
const answer = (id: string, extra: object = {}, ms = HOUR) => ({
  expiresAt: new Date(Date.now() + ms).toISOString(),
  profile: { _id: id, ...extra },
});

let store: Map<string, string>;
const request = vi.fn();

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
  request.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', request);
});
afterEach(() => vi.unstubAllGlobals());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('session on this phone', () => {
  it('remembers whose login it is and when it ends, and nothing secret', () => {
    expect(Auth.login({ ...answer('u1', { name: 'Ann', isGuest: true }), token: 'secret' })).toBe(true);
    expect(Auth.loggedIn()).toBe(true);
    expect(Auth.getSessionInfo()?.isGuest).toBe(true);
    expect([...store.values()].join()).not.toMatch(/secret|Ann/);
  });

  it('refuses an answer without a finished login', () => {
    for (const bad of [null, undefined, {}, { expiresAt: 'soon', profile: { _id: 'u1' } }, { expiresAt: new Date().toISOString() }]) {
      expect(readSession(bad)).toBeNull();
      expect(Auth.login(bad)).toBe(false);
    }
    expect(Auth.loggedIn()).toBe(false);
  });

  it('is over at its end time, and says which kind of login ended', () => {
    Auth.login(answer('u1', {}, -1));
    expect(Auth.loggedIn()).toBe(false);
    expect(Auth.getExpiredReason()).toBe('expired');
    Auth.login(answer('g1', { isGuest: true }, -1));
    expect(Auth.getExpiredReason()).toBe('guest_expired');
  });

  it('copes with broken storage', () => {
    store.set('ff-session', '{nope');
    expect(Auth.getSessionInfo()).toBeNull();
    expect(Auth.loggedIn()).toBe(false);
  });
});

describe('logging out', () => {
  it('clears the cookie on the server and the rounds on the phone, and keeps unsent scores', async () => {
    Auth.login(answer('u1'));
    store.set('ff-trip-copy', '[1]');
    store.set('ff-score-outbox', '[2]');
    Auth.logout();
    await settle();
    expect(request.mock.calls[0][1].body).toContain('logout');
    expect(store.has('ff-session')).toBe(false);
    expect(store.has('ff-trip-copy')).toBe(false);
    expect(store.has('ff-score-outbox')).toBe(true);
    expect(store.has('ff-pending-logout')).toBe(false);
  });

  it('with no signal, finishes at the next start', async () => {
    request.mockRejectedValueOnce(new TypeError('offline'));
    Auth.logout();
    await settle();
    expect(store.has('ff-pending-logout')).toBe(true);
    Auth.finishLogout();
    await settle();
    expect(request).toHaveBeenCalledTimes(2);
    expect(store.has('ff-pending-logout')).toBe(false);
  });

  it('is only settled once the server answered, so a new login can wait for it', async () => {
    let answerNow = () => {};
    request.mockReturnValueOnce(new Promise((resolve) => { answerNow = () => resolve({ ok: true }); }));
    Auth.logout();
    let settled = false;
    const waiting = Auth.logoutSettled().then(() => { settled = true; });
    await settle();
    expect(settled).toBe(false);
    answerNow();
    await waiting;
    expect(settled).toBe(true);
  });

  it('a new login cancels a log out that was still waiting', () => {
    store.set('ff-pending-logout', '1');
    Auth.login(answer('u1'));
    Auth.finishLogout();
    expect(request).not.toHaveBeenCalled();
  });

  it('removes the token older versions kept in storage', () => {
    store.set('id_token', 'old');
    Auth.finishLogout();
    expect(store.has('id_token')).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });
});

describe('the update from the old kind of login', () => {
  const oldToken = (data: object) => `x.${btoa(JSON.stringify({ data }))}.y`;

  it('keeps unsent scores for the person they belong to, and only for them', () => {
    for (const [next, kept] of [['u1', true], ['u2', false]] as const) {
      store.clear();
      store.set('id_token', oldToken({ _id: 'u1', username: 'Ann' }));
      store.set('ff-score-outbox', '[2]');
      Auth.finishLogout();
      expect(store.has('id_token')).toBe(false);
      Auth.login(answer(next));
      expect(store.has('ff-score-outbox')).toBe(kept);
    }
  });
});

describe('a shared phone', () => {
  it('a guest neither loses the owner their unsent scores nor sees their rounds', () => {
    Auth.login(answer('u1'));
    store.set('ff-score-outbox', '[2]');
    store.set('ff-trip-copy', '[1]');
    Auth.login(answer('g1', { isGuest: true }));
    expect(store.has('ff-trip-copy')).toBe(false);
    Auth.login(answer('u1'));
    expect(store.has('ff-score-outbox')).toBe(true);
  });

  it('gives the same person their unsent scores back, and never someone else', async () => {
    Auth.login(answer('u1'));
    store.set('ff-score-outbox', '[2]');
    Auth.logout();
    Auth.login(answer('u1'));
    expect(store.has('ff-score-outbox')).toBe(true);
    Auth.logout();
    Auth.login(answer('u2'));
    expect(store.has('ff-score-outbox')).toBe(false);
  });
});
