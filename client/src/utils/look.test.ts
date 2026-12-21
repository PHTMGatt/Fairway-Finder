import { describe, expect, it } from 'vitest';
import { applyLook, currentLook, parseLook } from './look';

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};
const fakeRoot = () => ({ dataset: {} as Record<string, string | undefined> }) as unknown as HTMLElement;

describe('look samples', () => {
  it('accepts only the sample letters a to e, and off', () => {
    expect(parseLook('A')).toBe('a');
    expect(parseLook('b')).toBe('b');
    expect(parseLook('c')).toBe('c');
    expect(parseLook('d')).toBe('d');
    expect(parseLook('E')).toBe('e');
    expect(parseLook('f')).toBeNull();
    expect(parseLook('off')).toBe('off');
    expect(parseLook('purple')).toBeNull();
    expect(parseLook(null)).toBeNull();
  });

  it('?look=b sets the page and is remembered on the next visit', () => {
    const storage = memoryStorage();
    const root = fakeRoot();
    expect(applyLook('?look=b', storage, root)).toBe('b');
    expect(root.dataset.look).toBe('b');
    const next = fakeRoot();
    expect(applyLook('', storage, next)).toBe('b');
    expect(currentLook(next)).toBe('b');
  });

  it('?look=off goes back to today\u2019s look', () => {
    const storage = memoryStorage();
    applyLook('?look=a', storage, fakeRoot());
    const root = fakeRoot();
    expect(applyLook('?look=off', storage, root)).toBeNull();
    expect(root.dataset.look).toBeUndefined();
    // With nothing asked or stored, look E is the default.
    expect(applyLook('', storage, fakeRoot())).toBe('e');
  });

  it('?bg=1|2|3 sets a background swatch for this visit only', () => {
    const root = fakeRoot();
    applyLook('?bg=2', memoryStorage(), root);
    expect(root.dataset.bg).toBe('2');
    applyLook('?bg=9', memoryStorage(), root);
    expect(root.dataset.bg).toBeUndefined();
  });
});
