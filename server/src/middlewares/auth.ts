import type { Request, RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { AUTH_COOKIE, verifyToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { forbidden, unauthenticated } from '../lib/errors.js';
import type { AuthUser } from '../types/express.js';

/**
 * [1단계: 인증] 쿠키의 JWT를 검사하고, DB에서 사용자를 다시 읽어 req.user에 넣는다.
 * 토큰의 역할을 그대로 믿지 않고 DB 값을 쓰므로, 비활성화나 역할 변경이 즉시 반영된다.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies?.[AUTH_COOKIE];
  if (typeof token !== 'string' || token.length === 0) {
    return next(unauthenticated());
  }

  const payload = verifyToken(token);
  if (!payload) {
    return next(unauthenticated('로그인이 만료되었습니다. 다시 로그인해 주세요.'));
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, role: true, nickname: true, isActive: true },
  });
  if (!user || !user.isActive) {
    return next(unauthenticated('사용할 수 없는 계정입니다.'));
  }

  req.user = { id: user.id, role: user.role, nickname: user.nickname };
  next();
};

/** [2단계: 권한] 특정 역할만 통과시킨다. 반드시 requireAuth 뒤에 둔다. */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(unauthenticated());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

/** requireAuth를 통과한 핸들러에서 로그인 사용자를 꺼낸다. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthenticated();
  return req.user;
}
