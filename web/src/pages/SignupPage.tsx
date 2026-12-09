import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import { useAuth } from '../auth/auth-context';
import { ErrorAlert } from '../components/ErrorAlert';

export function SignupPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', nickname: '' });
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      await authApi.signup(form.email, form.password, form.nickname);
      await login(form.email, form.password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.details) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card card-narrow">
      <h1>회원가입</h1>
      <p className="muted">가입하면 1,000P를 드려요. 포인트를 걸고 도움을 요청해 보세요.</p>
      <ErrorAlert error={error} />
      <form onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="email">이메일</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={set('email')}
          />
          {fieldErrors.email && <div className="field-error">{fieldErrors.email}</div>}
        </div>
        <div className="field">
          <label htmlFor="nickname">닉네임</label>
          <input id="nickname" value={form.nickname} onChange={set('nickname')} maxLength={20} />
          {fieldErrors.nickname && <div className="field-error">{fieldErrors.nickname}</div>}
        </div>
        <div className="field">
          <label htmlFor="password">비밀번호</label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={set('password')}
          />
          <div className="hint">영문과 숫자를 포함해 8자 이상</div>
          {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}
        </div>
        <div className="field">
          <button className="btn btn-block" disabled={submitting}>
            {submitting ? '가입 중...' : '가입하기'}
          </button>
        </div>
      </form>
      <p className="small muted">
        이미 계정이 있나요? <Link to="/login">로그인</Link>
      </p>
    </div>
  );
}
