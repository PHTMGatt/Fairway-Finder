import { describe, expect, it } from 'vitest';
import { getLoginReasonMessage } from './loginReason';

describe('login expiry messaging', () => {
  it('explains a normal session expiry', () => {
    expect(getLoginReasonMessage('expired')).toBe('Your session expired. Please log in again.');
  });

  it('explains Guest Demo cleanup separately', () => {
    expect(getLoginReasonMessage('guest_expired')).toBe('Your Guest Demo expired. Its temporary data has been deleted.');
    expect(getLoginReasonMessage(null)).toBeNull();
  });
});

// Phone password managers only offer to fill a login form whose fields say what they hold.
const loginSource = import.meta.glob('./Login.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('login form autofill', () => {
  it('marks the email and current password fields for password managers', () => {
    const source = loginSource['./Login.tsx'];
    expect(source).toMatch(/name="email"[\s\S]{0,120}autoComplete="email"/);
    expect(source).toMatch(/name="password"[\s\S]{0,120}autoComplete="current-password"/);
  });
});

describe('play as a guest from log in', () => {
  // Bryen 2026-12-21: "Start a round" only linked to Play and never created the guest session.
  it('starts a guest session and then opens Play, rather than linking to it', () => {
    const source = loginSource['./Login.tsx'];
    expect(source).toMatch(/<GuestDemoButton[\s\S]{0,200}destination="\/courses"/);
    expect(source).not.toMatch(/to="\/courses"/);
  });

  // Bryen 2026-12-22: one plain button, not a box of text beside a "Start a round" button.
  it('is one full-width button in the same style as the form', () => {
    const source = loginSource['./Login.tsx'];
    expect(source).toMatch(/<GuestDemoButton[\s\S]{0,120}ff-btn--block[\s\S]{0,120}label="Continue as guest"/);
    expect(source).not.toMatch(/Start a round|Private to this phone/);
  });
});
