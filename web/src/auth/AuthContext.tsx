import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onSessionExpired } from '../api/client';
import { authApi } from '../api/endpoints';
import type { Me } from '../api/types';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  // 사용 중 로그인이 만료되면 로그아웃 상태로 바꾼다. 보호된 화면은 로그인 화면으로 이동하고,
  // 다시 로그인하면 보던 화면으로 돌아간다.
  useEffect(
    () =>
      onSessionExpired(() => {
        setUser(null);
        setSessionExpired(true);
      }),
    [],
  );

  // 첫 화면: 쿠키에 남은 로그인이 있는지 서버에 확인한다.
  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then(
        ({ user }) => {
          if (active) setUser(user);
        },
        () => {
          if (active) setUser(null);
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { user } = await authApi.me();
      setUser(user);
    } catch {
      setUser(null);
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await authApi.login(email, password);
    setUser(user);
    setSessionExpired(false);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, sessionExpired, login, logout, refresh }),
    [user, loading, sessionExpired, login, logout, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
