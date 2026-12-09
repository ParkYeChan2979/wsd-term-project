import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, onSessionExpired, toQuery } from './client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api', () => {
  it('항상 상대 경로 /api로, 쿠키를 포함해 호출한다 (배포 서버의 API를 부르도록)', async () => {
    const fetchMock = vi.fn(async () => json(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await api('/requests', { method: 'POST', body: { title: 't' } });

    expect(fetchMock).toHaveBeenCalledWith('/api/requests', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{"title":"t"}',
    });
  });

  it('서버의 오류 응답을 code·message·details가 담긴 ApiError로 바꾼다', async () => {
    const details = [{ field: 'title', message: '제목은 2자 이상이어야 합니다.' }];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(400, {
          error: { code: 'VALIDATION_ERROR', message: '입력값을 확인해 주세요.', details },
        }),
      ),
    );

    const err = await api('/requests').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: '입력값을 확인해 주세요.',
      details,
    });
  });

  it('JSON이 아닌 오류 응답과 네트워크 실패도 이유가 있는 ApiError가 된다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Bad Gateway', { status: 502 })),
    );
    await expect(api('/health')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(api('/health')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('204 응답은 본문 없이 끝난다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    await expect(api('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });
});

describe('toQuery', () => {
  it('빈 값은 빼고 쿼리 문자열을 만든다', () => {
    expect(toQuery({ status: 'OPEN', category: '', q: undefined, page: 2 })).toBe(
      '?status=OPEN&page=2',
    );
    expect(toQuery({})).toBe('');
  });
});

describe('onSessionExpired', () => {
  it('로그인이 필요한 API의 401만 세션 만료로 알린다 (/auth/*의 401은 제외)', async () => {
    const listener = vi.fn();
    const off = onSessionExpired(listener);
    const unauthorized = { error: { code: 'UNAUTHENTICATED', message: '로그인이 필요합니다.' } };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, unauthorized)),
    );

    await expect(api('/auth/login', { method: 'POST', body: {} })).rejects.toThrow(ApiError);
    expect(listener).not.toHaveBeenCalled();

    await expect(api('/requests')).rejects.toThrow(ApiError);
    expect(listener).toHaveBeenCalledTimes(1);

    off();
    await expect(api('/requests')).rejects.toThrow(ApiError);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
