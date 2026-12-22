// Turns on the service worker (public/sw.js) in the built app, so it opens with no signal.
export const keepAppOffline = () => {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sendLoaded = (worker: ServiceWorker | null) => {
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    worker?.postMessage({ keep: loaded.filter((url) => url.startsWith(`${window.location.origin}/assets/`)) });
  };
  window.addEventListener('load', () => {
    void (async () => {
      try {
        // Files loaded after the first list but before the worker takes over are sent then.
        navigator.serviceWorker.addEventListener('controllerchange', () => sendLoaded(navigator.serviceWorker.controller));
        await navigator.serviceWorker.register('/sw.js');
        sendLoaded((await navigator.serviceWorker.ready).active);
      } catch {
        // Private windows can refuse it; the app works the same online.
      }
    })();
  });
};
