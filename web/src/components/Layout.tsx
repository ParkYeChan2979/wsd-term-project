import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { points } from '../lib/format';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = async () => {
    // 로그인 화면으로 먼저 이동한 뒤 로그아웃한다. 반대로 하면 보호된 페이지가
    // "원래 보던 주소"를 기억해, 다음에 로그인한 사람이 그 페이지로 이동하게 된다.
    navigate('/login', { replace: true });
    await logout();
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
              <span className="row">
                {user.nickname}
                {user.role === 'ADMIN' && <span className="badge badge-blue">관리자</span>}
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
