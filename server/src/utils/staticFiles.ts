// server/src/utils/staticFiles.ts
// Serves the built client. Vite puts a content hash in every /assets name, so those files never
// change and browsers may keep them for a year; everything else (index.html, icons, manifest) is
// re-checked, so a deploy shows up on the next load.

import { readFileSync } from 'fs';
import path from 'path';
import express from 'express';
import type { Express, Request, Response } from 'express';
import { rateLimitMiddleware, staticLimiter } from './rateLimit.js';

export const IMMUTABLE = 'public, max-age=31536000, immutable';
export const REVALIDATE = 'no-cache';

export const serveClient = (app: Express, clientDir: string) => {
  // Every app address answers with this page; a deploy restarts the server, so once is enough.
  const page = readFileSync(path.join(clientDir, 'index.html'), 'utf8');

  app.use(
    '/assets',
    express.static(path.join(clientDir, 'assets'), {
      index: false,
      setHeaders: (res) => res.setHeader('Cache-Control', IMMUTABLE),
    }),
    // A missing asset (an old tab after a deploy) must be a 404: answering with index.html would
    // hand the browser HTML where it expects a script.
    (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).type('text/plain').send('Not found');
    }
  );
  app.use(
    express.static(clientDir, {
      setHeaders: (res) => res.setHeader('Cache-Control', REVALIDATE),
    })
  );
  app.get('*', rateLimitMiddleware(staticLimiter), (_req, res: Response) => {
    res.setHeader('Cache-Control', REVALIDATE);
    res.type('html').send(page);
  });
};
