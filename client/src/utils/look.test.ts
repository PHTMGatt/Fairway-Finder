import { describe, expect, it } from 'vitest';
import { applyLook, DESIGN_SCOPE } from './look';

const fakeRoot = () => ({ dataset: {} as DOMStringMap });

describe('design scope', () => {
  it('always sets the chosen look and clears the old A/B flags', () => {
    const root = fakeRoot();
    root.dataset.card = 'gloss';
    root.dataset.bg = '2';
    const removed: string[] = [];
    applyLook({ removeItem: (key) => removed.push(key) }, root);
    expect(root.dataset.look).toBe(DESIGN_SCOPE);
    expect(root.dataset.card).toBeUndefined();
    expect(root.dataset.bg).toBeUndefined();
    expect(removed).toEqual(['ff-look']);
  });

  it('still sets the scope when storage is blocked', () => {
    const root = fakeRoot();
    applyLook({ removeItem: () => { throw new Error('blocked'); } }, root);
    expect(root.dataset.look).toBe(DESIGN_SCOPE);
  });
});
