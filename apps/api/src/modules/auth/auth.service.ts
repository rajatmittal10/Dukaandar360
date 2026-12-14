import crypto from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { STARTER_CATEGORIES, type LoginInput, type SignupInput, type AuthResponse } from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { conflict, unauthorized } from '../../lib/errors';
import {
  REFRESH_TOKEN_DAYS,
  generateRefreshToken,
  hashToken,
  signAccessToken,
} from '../../lib/tokens';

// Business logic only — no req/res here. That keeps it testable without HTTP.


type UserWithShop = {
  id: string;
  name: string;
  email: string;
  role: 'OWNER' | 'STAFF';
  shop: { id: string; name: string };
};

export interface Session extends AuthResponse {
  refreshToken: string;
}

/** familyId is new on login/signup, and carried over on refresh. */
async function createSession(
  user: UserWithShop,
  userAgent?: string,
  familyId: string = crypto.randomUUID(),
): Promise<Session> {
  const refreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      familyId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
      userAgent: userAgent?.slice(0, 200),
    },
  });

  return {
    accessToken: signAccessToken({ sub: user.id, shopId: user.shop.id, role: user.role }),
    refreshToken,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    shop: { id: user.shop.id, name: user.shop.name },
  };
}

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  passwordHash: true,
  shop: { select: { id: true, name: true } },
} as const;

/** Creates a new shop and its owner in ONE transaction: both or neither. */
export async function signup(input: SignupInput, userAgent?: string): Promise<Session> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict('An account with this email already exists');

  const passwordHash = await hash(input.password);

  const user = await prisma.$transaction(async (tx) => {
    const shop = await tx.shop.create({ data: { name: input.shopName, businessType: input.businessType } });
    // Starter categories for this kind of business, so the shop (and later the
    // bill scanner) has sensible sections from day one. "Other" starts empty.
    const starters = STARTER_CATEGORIES[input.businessType];
    if (starters.length > 0) {
      await tx.category.createMany({ data: starters.map((name) => ({ shopId: shop.id, name })) });
    }
    return tx.user.create({
      data: {
        shopId: shop.id,
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'OWNER',
      },
      select: userSelect,
    });
  });

  return createSession(user, userAgent);
}

// A real hash to compare against when the email does not exist, so a wrong
// email and a wrong password take the same time (prevents email discovery).
let dummyHash: string | undefined;

export async function login(input: LoginInput, userAgent?: string): Promise<Session> {
  const user = await prisma.user.findUnique({ where: { email: input.email }, select: userSelect });

  if (!user) {
    dummyHash ??= await hash('dummy-password-for-timing');
    await verify(dummyHash, input.password);
    throw unauthorized('Wrong email or password');
  }

  const ok = await verify(user.passwordHash, input.password);
  if (!ok) throw unauthorized('Wrong email or password');
  if (!user.isActive) throw unauthorized('This login has been turned off. Ask the shop owner.');

  return createSession(user, userAgent);
}

/**
 * Refresh-token ROTATION: every refresh revokes the old token and issues a new one.
 * If a token that was already revoked is used again, someone may have stolen it,
 * so we revoke ALL of that user's sessions (reuse detection).
 */
export async function refresh(rawToken: string | undefined, userAgent?: string): Promise<Session> {
  if (!rawToken) throw unauthorized();

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: { select: userSelect } },
  });

  if (!stored) throw unauthorized();

  if (stored.expiresAt < new Date() || !stored.user.isActive) throw unauthorized();

  if (stored.revokedAt) {
    // Grace window: two browser tabs may refresh at the same moment with the same
    // cookie; the second arrives just after the first rotated it. That is not theft.
    // Only ROTATED tokens qualify. A logged-out token (rotatedAt = null) never does.
    const REUSE_GRACE_MS = 30_000;
    if (stored.rotatedAt && Date.now() - stored.rotatedAt.getTime() < REUSE_GRACE_MS) {
      return createSession(stored.user, userAgent, stored.familyId);
    }

    // Otherwise an old token is being replayed: possible theft. End this whole
    // login session (family) so the thief's copy dies too.
    await revokeFamily(stored.familyId);
    throw unauthorized('Session ended for security. Please log in again.');
  }

  const now = new Date();
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: now, rotatedAt: now } });
  return createSession(stored.user, userAgent, stored.familyId);
}

/** Ends every token of one login session, and clears rotatedAt so no grace window applies. */
async function revokeFamily(familyId: string) {
  await prisma.refreshToken.updateMany({
    where: { familyId },
    data: { revokedAt: new Date(), rotatedAt: null },
  });
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
  if (stored) await revokeFamily(stored.familyId);
}

export async function me(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: userSelect });
  if (!user || !user.isActive) throw unauthorized();
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    shop: user.shop,
  };
}
