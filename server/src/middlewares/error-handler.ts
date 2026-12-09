import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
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

  const retryAfter = (appError.details as { retryAfterSeconds?: number } | undefined)
    ?.retryAfterSeconds;
  if (appError.status === 429 && retryAfter) res.setHeader('Retry-After', String(retryAfter));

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
    return new AppError(
      400,
      'VALIDATION_ERROR',
      details[0]?.message ?? '입력값이 올바르지 않습니다.',
      details,
    );
  }

  // express.json()이 본문을 읽지 못했을 때: 크기 초과는 413, 그 밖(잘못된 JSON 등)은 400
  const bodyError = bodyParserErrorType(err);
  if (bodyError === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', '요청 본문이 너무 큽니다. (최대 100KB)');
  }
  if (bodyError) {
    return new AppError(400, 'VALIDATION_ERROR', '요청 본문이 올바른 JSON이 아닙니다.');
  }

  // DB 제약조건 위반: 코드의 검사를 통과했더라도 DB가 마지막으로 막아준 경우
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return new AppError(409, 'DUPLICATE', '이미 처리된 요청이거나 중복된 데이터입니다.');
    }
    if (err.code === 'P2025') {
      return new AppError(404, 'NOT_FOUND', '대상을 찾을 수 없습니다.');
    }
  }

  return new AppError(
    500,
    'INTERNAL_ERROR',
    '서버 내부 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
  );
}

/** body-parser가 만든 4xx 오류면 그 type(entity.parse.failed, entity.too.large …)을 돌려준다. */
function bodyParserErrorType(err: unknown): string | null {
  if (typeof err !== 'object' || err === null) return null;
  const { type, status } = err as { type?: unknown; status?: unknown };
  if (typeof type !== 'string' || typeof status !== 'number') return null;
  return status >= 400 && status < 500 ? type : null;
}
