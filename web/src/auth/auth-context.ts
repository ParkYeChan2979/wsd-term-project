import { createContext, useContext } from 'react';
import type { Me } from '../api/types';

export interface AuthState {
  user: Me | null;
  /** 첫 로딩(/auth/me 확인) 중인지 */
  loading: boolean;
  /** 사용 중에 로그인이 만료되어 로그아웃되었는지 (로그인 화면에서 이유를 안내) */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** 포인트가 바뀌는 작업 뒤에 잔액을 다시 읽는다. */
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth는 AuthProvider 안에서만 사용할 수 있습니다.');
  return ctx;
}
