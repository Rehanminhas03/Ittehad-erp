import type { NextFunction, Request, Response } from 'express';
import { unauthorized } from '../lib/errors';
import { loadAccess } from './grants';
import { verifyAccessToken } from './tokens';

/** Resolves `req.access` from the bearer token; responds 401 when missing or invalid. */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) throw unauthorized();
  const claims = verifyAccessToken(token);
  if (!claims) throw unauthorized('Invalid or expired token');
  const access = await loadAccess(claims.userId, claims.tokenVersion);
  if (!access) throw unauthorized('Session is no longer valid');
  // A user who reaches every dealership may look at one of them (the dealership picker): the header narrows their data to it.
  const picked = /^[0-9]{1,9}$/.test(String(req.headers['x-dealership-id'] ?? '')) ? Number(req.headers['x-dealership-id']) : null;
  const isAuthCall = req.originalUrl.startsWith('/api/auth');
  req.access = picked && !isAuthCall && access.hasAnyGlobal() ? access.narrowedTo(picked) : access;
  next();
}
