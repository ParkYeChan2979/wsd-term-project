import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';

function toApiError(err: unknown): ApiError {
  return err instanceof ApiError ? err : new ApiError(0, 'UNKNOWN', String(err));
}

interface Loaded<T> {
  /** 이 결과를 불러올 때의 key. 현재 key와 다르면 아직 새 결과를 기다리는 중이다. */
  key: string;
  data: T | null;
  error: ApiError | null;
}

/**
 * 화면이 열릴 때와 key가 바뀔 때 API를 불러오고, 작업 뒤 reload()로 다시 불러온다.
 * key가 빠르게 바뀌면(필터 연타 등) 늦게 도착한 이전 응답은 버린다.
 */
export function useApi<T>(fetcher: () => Promise<T>, key: string) {
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);

  useEffect(() => {
    let active = true;
    fetcherRef.current().then(
      (data) => {
        if (active) setLoaded({ key, data, error: null });
      },
      (err: unknown) => {
        if (active) setLoaded({ key, data: null, error: toApiError(err) });
      },
    );
    return () => {
      active = false;
    };
  }, [key]);

  const reload = useCallback(async () => {
    try {
      setLoaded({ key, data: await fetcherRef.current(), error: null });
    } catch (err) {
      setLoaded({ key, data: null, error: toApiError(err) });
    }
  }, [key]);

  return {
    // 다른 key의 결과(예: 이전 요청 상세)는 보여 주지 않는다. 잘못된 버튼이 잠깐이라도 보이지 않게.
    data: loaded?.key === key ? loaded.data : null,
    error: loaded?.key === key ? loaded.error : null,
    loading: loaded?.key !== key,
    reload,
  };
}
