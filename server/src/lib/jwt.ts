import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { env } from '../config/env.js';

export interface TokenPayload {
  /** 사용자 ID */
  sub: number;
  role: Role;
}

export const AUTH_COOKIE = 'token';

export function signToken(payload: TokenPayload): string {
  // JWT 표준상 sub는 문자열이므로 저장할 때 문자열로 바꾼다.
  return jwt.sign({ sub: String(payload.sub), role: payload.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

/** 서명과 만료 시간을 검사한다. 위조되었거나 만료된 토큰이면 null. */
export function verifyToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (typeof decoded === 'string') return null;
    const id = Number(decoded.sub);
    if (!Number.isInteger(id) || id <= 0) return null;
    return { sub: id, role: decoded.role as Role };
  } catch {
    return null;
  }
}
