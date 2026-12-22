// server/src/utils/session.ts
// The login lives in a cookie that page scripts can't read, so a script that ever got into the page
// could not copy it. SameSite=Strict keeps other sites from using it.
import type { Request, Response } from 'express';

// Browsers accept the __Host- name only over HTTPS, for this exact host and the whole site.
const cookieName = (secure: boolean) => (secure ? '__Host-ff_session' : 'ff_session');

const options = (secure: boolean) => ({ httpOnly: true, secure, sameSite: 'strict' as const, path: '/' });

export interface SessionCookie {
  set(token: string, expiresAt: Date): void;
  clear(): void;
}

export const readSessionCookie = (req: Pick<Request, 'headers' | 'secure'>): string | undefined => {
  const name = cookieName(req.secure);
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=') || undefined;
  }
  return undefined;
};

// req.secure is true behind Render's proxy (trust proxy) and false on a local http server.
export const sessionCookie = (req: Request, res: Response): SessionCookie => ({
  set: (token, expiresAt) => void res.cookie(cookieName(req.secure), token, { ...options(req.secure), expires: expiresAt }),
  clear: () => void res.clearCookie(cookieName(req.secure), options(req.secure)),
});
