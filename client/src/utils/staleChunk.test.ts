import { describe, expect, it, vi } from 'vitest';
import { reloadOnStaleChunk } from './staleChunk';

const setup = (storage?: Pick<Storage, 'getItem' | 'setItem'>) => {
  const target = new EventTarget();
  const saved = new Map<string, string>();
  const reload = vi.fn();
  let time = 1_000_000;
  reloadOnStaleChunk(
    target as unknown as Window,
    storage ?? { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => void saved.set(k, v) },
    reload,
    () => time
  );
  const fail = () => {
    const event = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { fail, reload, wait: (ms: number) => { time += ms; } };
};

describe('a page file that vanished in a deploy', () => {
  it('reloads once, then lets the error page show instead of looping', () => {
    const { fail, reload, wait } = setup();
    expect(fail()).toBe(true);
    expect(fail()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    wait(61_000);
    expect(fail()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload when storage is blocked', () => {
    const { fail, reload } = setup({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} });
    expect(fail()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
