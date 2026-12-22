// server/src/utils/securityHeaders.ts
// Baseline browser security headers without an extra dependency.
// The CSP allows this site plus Google's documented hosts for the Maps JavaScript API, which loads
// its own scripts, tiles and fonts and injects inline styles. Inline scripts are never allowed.

import type { Request, Response, NextFunction } from 'express';

const GOOGLE_MAPS = 'https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.ggpht.com https://*.googleusercontent.com';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' blob: ${GOOGLE_MAPS}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: ${GOOGLE_MAPS}`,
  `connect-src 'self' data: blob: ${GOOGLE_MAPS}`,
  'frame-src https://*.google.com',
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export const securityHeaders =
  (production: boolean) => (_req: Request, res: Response, next: NextFunction) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  };
