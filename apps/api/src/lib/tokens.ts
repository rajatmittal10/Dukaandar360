import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { Role } from '@prisma/client';

// Two-token auth:
// - Access token: short-lived JWT (15 min), sent in the Authorization header,
//   kept only in memory on the frontend (not localStorage -> safer from XSS).
// - Refresh token: long-lived random string in an httpOnly cookie (JavaScript
//   cannot read it). Used only to get a new access token. Rotated on every use.

export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TOKEN_DAYS = 30;

export interface AccessPayload {
  sub: string; // userId
  shopId: string;
  role: Role;
}

export function signAccessToken(payload: AccessPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

export function verifyAccessToken(token: string): AccessPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
