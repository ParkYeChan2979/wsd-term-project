import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { requestsApi } from '../api/endpoints';
import type { Category } from '../api/types';
import { useAuth } from '../auth/auth-context';
import { ErrorAlert } from '../components/ErrorAlert';
import { Loading } from '../components/Loading';
import { CATEGORY_LABEL, newIdempotencyKey, points, toLocalInput } from '../lib/format';

interface FormState {
  title: string;
  description: string;
  category: Category;
  rewardPoints: string;
  dueAt: string;
}

const defaultDue = () => toLocalInput(new Date(Date.now() + 2 * 24 * 3600_000));

/**
 * 요청 작성(/requests/new)과 수정(/requests/:id/edit)을 함께 처리한다.
 * 두 주소는 같은 컴포넌트라 React가 상태를 재사용하므로, 주소마다 key를 달리해
 * 수정 화면의 입력값·오류가 작성 화면(또는 다른 요청의 수정 화면)에 남지 않게 한다.
 */
export function RequestFormPage() {
  const { id } = useParams();
  return <RequestForm key={id ?? 'new'} id={id} />;
}

function RequestForm({ id }: { id: string | undefined }) {
  const isEdit = id !== undefined;
  const { user, refresh } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState<FormState>({
    title: '',
    description: '',
    category: 'STUDY',
    rewardPoints: '100',
    dueAt: defaultDue(),
  });
  const [loading, setLoading] = useState(isEdit);
  // 수정 화면을 열 수 없는 이유(없는 요청, 남의 요청, 수정할 수 없는 상태). 있으면 폼 대신 보여 준다.
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  // 이 화면에서 보내는 등록 요청은 모두 같은 키를 쓴다 → 여러 번 눌러도 1건만 생성
  const [idempotencyKey] = useState(newIdempotencyKey);

  useEffect(() => {
    if (!isEdit) return;
    requestsApi
      .get(Number(id))
      .then(({ request }) => {
        if (!request.actions.edit) {
          const mine = request.requester.id === user?.id;
          setLoadError(
            mine
              ? new ApiError(
                  409,
                  'INVALID_STATE',
                  '지원자가 있거나 모집이 끝난 요청은 수정할 수 없습니다.',
                )
              : new ApiError(403, 'FORBIDDEN', '본인이 등록한 요청만 수정할 수 있습니다.'),
          );
          return;
        }
        setForm({
          title: request.title,
          description: request.description,
          category: request.category,
          rewardPoints: String(request.rewardPoints),
          dueAt: toLocalInput(new Date(request.dueAt)),
        });
      })
      .catch(setLoadError)
      .finally(() => setLoading(false));
  }, [id, isEdit, user?.id]);

  const set =
    (key: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm({ ...form, [key]: e.target.value });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    // 마감 시각을 비우거나 덜 입력하면 빈 값이 온다. 변환하다 멈추지 않도록 먼저 안내한다.
    const due = new Date(form.dueAt);
    if (Number.isNaN(due.getTime())) {
      setFieldErrors({ dueAt: '마감 시각을 입력해 주세요.' });
      setSubmitting(false);
      return;
    }
    const dueAt = due.toISOString();
    try {
      if (isEdit) {
        await requestsApi.update(Number(id), {
          title: form.title,
          description: form.description,
          category: form.category,
          dueAt,
        });
        navigate(`/requests/${id}`);
      } else {
        const { request } = await requestsApi.create(
          { ...form, rewardPoints: Number(form.rewardPoints), dueAt },
          idempotencyKey,
        );
        await refresh(); // 잔액이 줄었으므로 헤더의 포인트를 갱신
        navigate(`/requests/${request.id}`, { replace: true });
      }
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.details) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loading />;

  if (loadError) {
    return (
      <div className="card" style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1>요청 수정</h1>
        <ErrorAlert error={loadError} />
        <Link to={id && /^\d+$/.test(id) ? `/requests/${id}` : '/'}>← 돌아가기</Link>
      </div>
    );
  }

  return (
    <div className="card" style={{ maxWidth: 640, margin: '0 auto' }}>
      <h1>{isEdit ? '요청 수정' : '도움 요청하기'}</h1>
      {!isEdit && user && (
        <div className="alert alert-info">
          등록하면 보상 포인트가 잔액에서 <b>미리 묶이고</b>, 도움이 완료되면 도우미에게 지급돼요.
          모집 중에 취소하면 돌려받아요. (현재 잔액 {points(user.pointBalance)})
        </div>
      )}
      <ErrorAlert error={error} />
      <form onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="title">제목</label>
          <input
            id="title"
            value={form.title}
            onChange={set('title')}
            maxLength={100}
            placeholder="예) 자료구조 과제 코드 리뷰"
          />
          {fieldErrors.title && <div className="field-error">{fieldErrors.title}</div>}
        </div>
        <div className="field">
          <label htmlFor="description">내용</label>
          <textarea
            id="description"
            value={form.description}
            onChange={set('description')}
            maxLength={2000}
            placeholder="어떤 도움이 필요한지, 언제·어디서인지 적어 주세요."
          />
          {fieldErrors.description && <div className="field-error">{fieldErrors.description}</div>}
        </div>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="field" style={{ flex: 1, marginTop: 14 }}>
            <label htmlFor="category">카테고리</label>
            <select id="category" value={form.category} onChange={set('category')}>
              {Object.entries(CATEGORY_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: 1, marginTop: 14 }}>
            <label htmlFor="rewardPoints">보상 포인트</label>
            <input
              id="rewardPoints"
              type="number"
              min={10}
              max={1000}
              step={10}
              value={form.rewardPoints}
              onChange={set('rewardPoints')}
              disabled={isEdit}
            />
            <div className="hint">
              {isEdit ? '보상은 이미 묶여 있어 수정할 수 없어요.' : '10P ~ 1,000P'}
            </div>
            {fieldErrors.rewardPoints && (
              <div className="field-error">{fieldErrors.rewardPoints}</div>
            )}
          </div>
        </div>
        <div className="field">
          <label htmlFor="dueAt">마감 시각</label>
          <input id="dueAt" type="datetime-local" value={form.dueAt} onChange={set('dueAt')} />
          <div className="hint">지금 이후, 30일 이내. 마감이 지나면 새 지원을 받지 않아요.</div>
          {fieldErrors.dueAt && <div className="field-error">{fieldErrors.dueAt}</div>}
        </div>
        <div className="row" style={{ marginTop: 20 }}>
          <span className="spacer" />
          <Link to={isEdit ? `/requests/${id}` : '/'} className="btn btn-secondary">
            취소
          </Link>
          <button className="btn" disabled={submitting}>
            {submitting ? '저장 중...' : isEdit ? '수정 저장' : '등록하기'}
          </button>
        </div>
      </form>
    </div>
  );
}
