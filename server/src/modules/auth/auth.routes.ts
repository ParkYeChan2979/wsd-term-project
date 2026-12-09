import { Router, type CookieOptions } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { AUTH_COOKIE, signToken } from '../../lib/jwt.js';
import {
  assertLoginAllowed,
  clearLoginFailures,
  recordLoginFailure,
  throttleKey,
} from '../../lib/login-throttle.js';
import { validateBody } from '../../middlewares/validate.js';
import { currentUser, requireAuth } from '../../middlewares/auth.js';
import { loginSchema, signupSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';

export const authRouter = Router();

const cookieOptions: CookieOptions = {
  httpOnly: true, // 자바스크립트로 읽을 수 없어 XSS로 토큰을 훔치기 어렵다
  sameSite: 'lax', // 다른 사이트에서 보낸 POST 요청에는 쿠키가 붙지 않는다 (CSRF 완화)
  secure: env.COOKIE_SECURE,
  path: '/',
};

authRouter.post('/signup', validateBody(signupSchema), async (req, res) => {
  const user = await authService.signup(req.body);
  res.status(201).json({ user });
});

authRouter.post('/login', validateBody(loginSchema), async (req, res) => {
  // 실패가 쌓인 (IP, 이메일)은 비밀번호를 확인하기 전에 거절한다.
  const key = throttleKey(req.ip, req.body.email);
  assertLoginAllowed(key);

  let user;
  try {
    user = await authService.login(req.body);
  } catch (err) {
    if (err instanceof AppError && err.status === 401) recordLoginFailure(key);
    throw err;
  }
  clearLoginFailures(key);
  const token = signToken({ sub: user.id, role: user.role });
  res.cookie(AUTH_COOKIE, token, cookieOptions).json({ user });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, cookieOptions).status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await authService.getMe(currentUser(req).id);
  res.json({ user });
});
