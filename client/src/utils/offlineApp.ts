// Turns on the service worker (public/sw.js) in the built app, so it opens with no signal.
export const keepAppOffline = () => {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    void (async () => {
      try {
        await navigator.serviceWorker.register('/sw.js');
        const { active } = await navigator.serviceWorker.ready;
        const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
        active?.postMessage({ keep: loaded.filter((url) => url.startsWith(`${window.location.origin}/assets/`)) });
      } catch {
        // Private windows can refuse it; the app works the same online.
      }
    })();
  });
};
