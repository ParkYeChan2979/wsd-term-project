import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';

/** 등록되지 않은 API 경로 */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', `존재하지 않는 API입니다: ${req.method} ${req.originalUrl}`));
};

/** 모든 에러를 `{ error: { code, message } }` 형식으로 바꿔 응답한다. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const appError = toAppError(err);

  if (appError.status >= 500) {
    console.error('[error]', err);
  }

  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details ? { details: appError.details } : {}),
    },
  });
};

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return new AppError(400, 'VALIDATION_ERROR', details[0]?.message ?? '입력값이 올바르지 않습니다.', details);
  }

  // express.json()이 잘못된 JSON 본문을 만났을 때
  if (isBodyParseError(err)) {
    return new AppError(400, 'VALIDATION_ERROR', '요청 본문이 올바른 JSON이 아닙니다.');
  }

  return new AppError(500, 'INTERNAL_ERROR', '서버 내부 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
}

function isBodyParseError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed';
}
