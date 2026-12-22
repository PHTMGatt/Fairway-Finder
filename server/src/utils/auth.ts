// server/src/utils/auth.ts

import jwt from 'jsonwebtoken';
import { GraphQLError } from 'graphql';
import express from 'express';
import { readSessionCookie } from './session.js';

interface UserPayload {
  username: string;
  email: string;
  _id: string;
  issuedAt?: number; // Note; the token's iat (seconds), added when it is verified
  sessionVersion?: number; // Note; must match the Profile's, which goes up to end every login at once
}

// Note; How long a permanent login lasts before signing in again
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserPayload;
  }
}

const getSecret = (): string => {
  const secret = process.env.JWT_SECRET_KEY;
  if (!secret) {
    throw new Error('JWT_SECRET_KEY is not configured');
  }
  return secret;
};

/**
 * Authenticate from the session cookie, or from a standard Authorization header (API clients, tests).
 * Expired or invalid tokens never receive access and are never silently renewed.
 */
export const authenticateToken = ({
  req,
}: {
  req: express.Request;
  res?: express.Response;
}) => {
  const authorization = req.headers.authorization?.trim();
  const token = authorization
    ? authorization.replace(/^Bearer(\s+|$)/, '').trim()
    : readSessionCookie(req);

  if (!token) return req;

  try {
    const { data, iat } = jwt.verify(token, getSecret(), { algorithms: ['HS256'] }) as { data: UserPayload; iat?: number };
    req.user = { ...data, ...(iat === undefined ? {} : { issuedAt: iat }) };
  } catch (err: any) {
    console.warn(`Token verification failed: ${err?.name || 'invalid token'}`);
    delete req.user;
  }

  return req;
};

/**
 * When a login that starts now ends: after SESSION_TTL_SECONDS, or at `notAfter`
 * (a guest's expiresAt) if that comes first, so it can never outlive the guest account.
 */
export const sessionExpiry = (notAfter?: Date): Date => {
  const seconds = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  return new Date(1000 * (notAfter ? Math.min(seconds, Math.floor(notAfter.getTime() / 1000)) : seconds));
};

export const signToken = (
  username: string,
  email: string,
  _id: string,
  { notAfter, sessionVersion = 0 }: { notAfter?: Date | undefined; sessionVersion?: number | undefined } = {}
): string => {
  const payload: UserPayload = { username, email, _id, sessionVersion };
  const iat = Math.floor(Date.now() / 1000);
  return jwt.sign({ data: payload, iat, exp: sessionExpiry(notAfter).getTime() / 1000 }, getSecret(), { algorithm: 'HS256' });
};

export class AuthenticationError extends GraphQLError {
  constructor(message = 'You must be logged in.', extensions: Record<string, unknown> = {}) {
    super(message, { extensions: { ...extensions, code: 'UNAUTHENTICATED' } });
    Object.defineProperty(this, 'name', { value: 'AuthenticationError' });
  }
}
