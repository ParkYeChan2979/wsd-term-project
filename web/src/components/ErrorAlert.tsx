import { ApiError } from '../api/client';

/** 서버가 알려준 실패 이유를 그대로 보여준다. */
export function ErrorAlert({ error }: { error: unknown }) {
  if (!error) return null;
  const message =
    error instanceof ApiError
      ? error.message
      : '알 수 없는 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  return (
    <div className="alert alert-error" role="alert">
      {message}
    </div>
  );
}
