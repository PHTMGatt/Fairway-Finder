// Turns on the service worker (public/sw.js) in the built app, so it opens with no signal.
export const keepAppOffline = () => {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    void (async () => {
      try {
        await navigator.serviceWorker.register('/sw.js');
        const { active } = await navigator.serviceWorker.ready;
        // The worker misses files requested before it took over, including ones still downloading
        // then. The page reports every file as it finishes; ones already kept are skipped.
        new PerformanceObserver((list) => {
          const keep = list.getEntries().map((entry) => entry.name).filter((url) => url.startsWith(`${window.location.origin}/assets/`));
          if (keep.length) active?.postMessage({ keep });
        }).observe({ type: 'resource', buffered: true });
      } catch {
        // Private windows can refuse it; the app works the same online.
      }
    })();
  });
};
