// server/src/utils/shutdown.ts
// Render sends SIGTERM on every deploy. Finish the requests in flight (a score being saved), close
// the database, then exit; give up after a grace period so a stuck request can't block the deploy.

import type { Server } from 'http';

export const SHUTDOWN_GRACE_MS = 10_000;

interface ShutdownOptions {
  closeDatabase: () => Promise<unknown>;
  exit?: (code: number) => void;
  graceMs?: number;
}

export const createShutdown = (
  server: Pick<Server, 'close' | 'closeIdleConnections'>,
  { closeDatabase, exit = process.exit, graceMs = SHUTDOWN_GRACE_MS }: ShutdownOptions
) => {
  let stopping: Promise<void> | null = null;

  const stop = async () => {
    const timer = setTimeout(() => {
      console.error('⚠️ Shutdown took too long; exiting now.');
      exit(1);
    }, graceMs);
    try {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeIdleConnections();
      });
      await closeDatabase();
      clearTimeout(timer);
      exit(0);
    } catch (error) {
      clearTimeout(timer);
      console.error('⚠️ Shutdown failed:', error);
      exit(1);
    }
  };

  // Render may repeat the signal; one shutdown is enough.
  return () => (stopping ??= stop());
};
