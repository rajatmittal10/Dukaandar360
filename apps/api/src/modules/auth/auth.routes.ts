import { Router, type Response, type CookieOptions } from 'express';
import rateLimit from 'express-rate-limit';
import { loginSchema, signupSchema } from '@ims/shared';
import { validateBody } from '../../middleware/validate';
import { getAuth, requireAuth } from '../../middleware/auth';
import { isProd } from '../../config/env';
import { REFRESH_TOKEN_DAYS } from '../../lib/tokens';
import * as authService from './auth.service';

export const authRouter = Router();

const COOKIE_NAME = 'rt';
const cookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript cannot read it -> XSS cannot steal it
  secure: isProd, // HTTPS only in production
  sameSite: 'lax', // not sent on cross-site POSTs -> CSRF protection
  path: '/api/auth', // only sent to auth endpoints, not every request
  maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
};

// Slow down password guessing: 10 attempts per 15 minutes per IP in production.
// Higher locally so development and automated tests are not locked out.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isProd ? 10 : 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMIT', message: 'Too many attempts. Try again in a few minutes.' } },
});

function sendSession(res: Response, session: authService.Session, status = 200) {
  const { refreshToken, ...body } = session;
  res.cookie(COOKIE_NAME, refreshToken, cookieOptions);
  res.status(status).json(body);
}

authRouter.post('/signup', authLimiter, validateBody(signupSchema), async (req, res) => {
  const session = await authService.signup(req.body, req.get('user-agent'));
  sendSession(res, session, 201);
});

authRouter.post('/login', authLimiter, validateBody(loginSchema), async (req, res) => {
  const session = await authService.login(req.body, req.get('user-agent'));
  sendSession(res, session);
});

authRouter.post('/refresh', async (req, res) => {
  try {
    const session = await authService.refresh(req.cookies?.[COOKIE_NAME], req.get('user-agent'));
    sendSession(res, session);
  } catch (err) {
    res.clearCookie(COOKIE_NAME, { path: cookieOptions.path });
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await authService.logout(req.cookies?.[COOKIE_NAME]);
  res.clearCookie(COOKIE_NAME, { path: cookieOptions.path });
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json(await authService.me(getAuth(req).userId));
});
