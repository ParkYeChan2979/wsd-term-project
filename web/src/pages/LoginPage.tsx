import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { ErrorAlert } from '../components/ErrorAlert';

export function LoginPage() {
  const { login, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card card-narrow">
      <h1>로그인</h1>
      <p className="muted">캠퍼스 품앗이에 오신 것을 환영합니다.</p>
      {sessionExpired && !error && (
        <div className="alert alert-info">로그인이 만료되었어요. 다시 로그인해 주세요.</div>
      )}
      <ErrorAlert error={error} />
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="email">이메일</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="password">비밀번호</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <button className="btn btn-block" disabled={submitting}>
            {submitting ? '로그인 중...' : '로그인'}
          </button>
        </div>
      </form>
      <p className="small muted">
        아직 계정이 없나요? <Link to="/signup">회원가입</Link>
      </p>
    </div>
  );
}
