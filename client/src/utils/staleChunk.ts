// A deploy replaces the hashed page files. A tab opened before it still asks for the old names and
// the page would crash, so reload once to pick up the new build. The time guard stops a reload loop
// when the file is missing for another reason (no signal).
const KEY = 'ff-stale-reload';
const RETRY_AFTER_MS = 60_000;

export const reloadOnStaleChunk = (
  target: Pick<Window, 'addEventListener'> = window,
  storage: Pick<Storage, 'getItem' | 'setItem'> = window.sessionStorage,
  reload: () => void = () => window.location.reload(),
  now: () => number = Date.now
): void => {
  target.addEventListener('vite:preloadError', (event: Event) => {
    try {
      if (now() - Number(storage.getItem(KEY) ?? 0) < RETRY_AFTER_MS) return;
      storage.setItem(KEY, String(now()));
    } catch {
      return; // Without storage a loop can't be ruled out; the error page shows instead.
    }
    event.preventDefault();
    reload();
  });
};
