import type { Request, Response, NextFunction } from 'express';
import type { Role } from '@prisma/client';
import { verifyAccessToken } from '../lib/tokens';
import { forbidden, unauthorized } from '../lib/errors';
import { prisma } from '../lib/prisma';

/**
 * Rejects the request unless it carries a valid access token AND the account is
 * still active. Checking the database on every request means that when the owner
 * turns off a staff login, it stops working at once, not when the token expires.
 * The role also comes from the database, so a changed role applies straight away.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw unauthorized();

  let payload: ReturnType<typeof verifyAccessToken>;
  try {
    payload = verifyAccessToken(header.slice(7));
  } catch {
    throw unauthorized('Session expired');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { shopId: true, role: true, isActive: true, sessionsResetAt: true },
  });
  if (!user || !user.isActive || user.shopId !== payload.shopId) throw unauthorized();
  // Password changed after this token was made: it no longer counts. (iat is in whole seconds.)
  const issuedAt = (payload as { iat?: number }).iat ?? 0;
  if (user.sessionsResetAt && issuedAt < Math.floor(user.sessionsResetAt.getTime() / 1000)) throw unauthorized();

  req.auth = { userId: payload.sub, shopId: user.shopId, role: user.role };
  next();
}

/** Use after requireAuth: requireRole('OWNER') blocks staff from owner-only routes. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw forbidden();
    next();
  };
}

/** Helper for route handlers: returns the auth info or throws. */
export function getAuth(req: Request) {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
