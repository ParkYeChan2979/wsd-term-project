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

/** 경로 파라미터의 숫자 ID를 검증해 돌려준다. */
export function parseId(value: unknown, label = 'ID'): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw badRequest(`${label}가 올바르지 않습니다.`);
  }
  return id;
}
