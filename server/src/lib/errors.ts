/**
 * API가 돌려주는 모든 실패는 AppError로 표현한다.
 * 에러 핸들러가 이것을 `{ error: { code, message } }` 형식의 응답으로 바꾼다.
 */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_STATE'
  | 'DUPLICATE'
  | 'INSUFFICIENT_POINTS'
  | 'PAYLOAD_TOO_LARGE'
  | 'TOO_MANY_REQUESTS'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'VALIDATION_ERROR', message, details);

export const unauthenticated = (message = '로그인이 필요합니다.') =>
  new AppError(401, 'UNAUTHENTICATED', message);

export const forbidden = (message = '이 작업을 할 권한이 없습니다.') =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (message = '대상을 찾을 수 없습니다.') =>
  new AppError(404, 'NOT_FOUND', message);

export const invalidState = (message: string) => new AppError(409, 'INVALID_STATE', message);

export const duplicate = (message: string) => new AppError(409, 'DUPLICATE', message);

export const insufficientPoints = (message = '포인트가 부족합니다.') =>
  new AppError(409, 'INSUFFICIENT_POINTS', message);

/** retryAfterSeconds는 응답 본문(details)과 Retry-After 헤더로 함께 전달된다. */
export const tooManyRequests = (message: string, retryAfterSeconds: number) =>
  new AppError(429, 'TOO_MANY_REQUESTS', message, { retryAfterSeconds });
