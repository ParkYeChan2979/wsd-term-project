import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { badRequest } from '../lib/errors.js';

/**
 * 요청 본문을 zod 스키마로 검증하고, 변환된 값으로 req.body를 바꾼다.
 * 검증에 실패하면 ZodError가 에러 핸들러로 전달되어 400 응답이 된다.
 */
export const validateBody =
  (schema: z.ZodType): RequestHandler =>
  (req, _res, next) => {
    req.body = schema.parse(req.body ?? {});
    next();
  };

/** DB의 id 컬럼(PostgreSQL integer)이 담을 수 있는 최댓값 */
export const MAX_DB_ID = 2_147_483_647;

/**
 * 경로 파라미터의 숫자 ID를 검증해 돌려준다.
 * 숫자만 허용하고("1e3", "1.5" 거절), DB 정수 범위를 넘는 값은 조회 전에 400으로 거절한다.
 */
export function parseId(value: unknown, label = 'ID'): number {
  const id = typeof value === 'string' && /^[0-9]{1,10}$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(id) || id <= 0 || id > MAX_DB_ID) {
    throw badRequest(`${label}가 올바르지 않습니다.`);
  }
  return id;
}
