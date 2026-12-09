/**
 * API 호출 도우미.
 * - 항상 상대 경로(/api/...)로 호출하므로 배포 환경에서도 localhost가 아닌 같은 서버로 요청한다.
 * - 로그인 쿠키(httpOnly)를 함께 보내기 위해 credentials: 'include'를 쓴다.
 * - 실패 응답 { error: { code, message } }는 ApiError로 바꿔 화면에서 이유를 보여준다.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: { field: string; message: string }[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: { field: string; message: string }[],
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
}

export async function api<T>(
  path: string,
  { method = 'GET', body, headers }: Options = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결할 수 없습니다. 네트워크를 확인해 주세요.');
  }

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'UNKNOWN',
      err?.message ?? `요청을 처리하지 못했습니다. (${res.status})`,
      err?.details,
    );
  }
  return data as T;
}

/** 쿼리 문자열 만들기: 값이 비어 있는 항목은 뺀다. */
export function toQuery(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}
