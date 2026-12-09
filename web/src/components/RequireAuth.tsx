import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { Role } from '../api/types';
import { useAuth } from '../auth/auth-context';
import { Loading } from './Loading';

/**
 * 로그인하지 않았으면 로그인 화면으로 보낸다. role이 맞지 않으면 안내만 보여준다.
 * 화면에서 막는 것은 편의일 뿐이며, 실제 권한 검사는 서버 API가 한다.
 */
export function RequireAuth({ children, role }: { children: ReactNode; role?: Role }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) {
    return <div className="alert alert-error">이 화면에 접근할 권한이 없습니다.</div>;
  }
  return <>{children}</>;
}
