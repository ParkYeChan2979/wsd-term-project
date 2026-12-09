import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { points } from '../lib/format';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      <header className="site-header">
        <div className="container">
          <NavLink to="/" className="brand">
            캠퍼스 <span>품앗이</span>
          </NavLink>
          <nav className="nav">
            <NavLink to="/" end>
              도움 요청
            </NavLink>
            {user?.role === 'STUDENT' && <NavLink to="/requests/new">요청하기</NavLink>}
            {user && <NavLink to="/me">내 활동</NavLink>}
            {user?.role === 'ADMIN' && <NavLink to="/admin/disputes">분쟁 관리</NavLink>}
          </nav>
          {user ? (
            <div className="user-box">
              {user.role === 'STUDENT' && (
                <span className="balance-chip">{points(user.pointBalance)}</span>
              )}
              <span>
                {user.nickname}
                {user.role === 'ADMIN' && <span className="badge badge-blue"> 관리자</span>}
              </span>
              <button className="btn btn-ghost" onClick={onLogout}>
                로그아웃
              </button>
            </div>
          ) : (
            <div className="user-box">
              <NavLink to="/login">로그인</NavLink>
              <NavLink to="/signup" className="btn">
                회원가입
              </NavLink>
            </div>
          )}
        </div>
      </header>
      <main>
        <div className="container">
          <Outlet />
        </div>
      </main>
    </>
  );
}
