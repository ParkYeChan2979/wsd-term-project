import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { requestsApi } from '../api/endpoints';
import type { Category, RequestStatus } from '../api/types';
import { useAuth } from '../auth/auth-context';
import { ErrorAlert } from '../components/ErrorAlert';
import { Loading } from '../components/Loading';
import { Pagination } from '../components/Pagination';
import { StatusBadge } from '../components/StatusBadge';
import { CATEGORY_LABEL, STATUS_LABEL, dueText, points } from '../lib/format';
import { useApi } from '../lib/useApi';

const PAGE_SIZE = 10;

export function RequestListPage() {
  const { user } = useAuth();
  // 필터를 URL에 두어 새로고침·뒤로 가기에도 같은 목록이 보이게 한다.
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? 'OPEN') as RequestStatus | '';
  const category = (params.get('category') ?? '') as Category | '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 1);

  const { data, error, loading } = useApi(
    () =>
      requestsApi.list({
        status: status || undefined,
        category: category || undefined,
        q: q || undefined,
        page,
        size: PAGE_SIZE,
      }),
    `list:${status}:${category}:${q}:${page}`,
  );

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    if (!('page' in patch)) next.set('page', '1');
    setParams(next);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>도움 요청</h1>
          <p>포인트를 걸고 올라온 도움 요청이에요. 도와주고 보상을 받아 보세요.</p>
        </div>
        {user?.role === 'STUDENT' && (
          <Link to="/requests/new" className="btn">
            도움 요청하기
          </Link>
        )}
      </div>

      <form className="filters" onSubmit={(e) => e.preventDefault()} role="search">
        {/* 뒤로 가기로 주소의 검색어가 바뀌면 입력창도 그 값으로 다시 그린다. */}
        <SearchInput key={q} initial={q} onSearch={(value) => update({ q: value })} />
        <select
          value={status}
          onChange={(e) => update({ status: e.target.value })}
          aria-label="상태"
        >
          <option value="">전체 상태</option>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => update({ category: e.target.value })}
          aria-label="카테고리"
        >
          <option value="">전체 카테고리</option>
          {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </form>

      <ErrorAlert error={error} />
      {loading && !data ? (
        <Loading />
      ) : data && data.items.length === 0 ? (
        <p className="empty">조건에 맞는 요청이 없어요.</p>
      ) : (
        data && (
          <>
            <p className="small muted">총 {data.total}건</p>
            <ul className="request-list">
              {data.items.map((r) => (
                <li key={r.id}>
                  <Link to={`/requests/${r.id}`} className="request-item">
                    <div className="row">
                      <StatusBadge status={r.status} />
                      <span className="badge badge-outline">{CATEGORY_LABEL[r.category]}</span>
                      <span className="spacer" />
                      <span className="reward">{points(r.rewardPoints)}</span>
                    </div>
                    <h3>{r.title}</h3>
                    <div className="request-meta">
                      <span>{r.requester.nickname}</span>
                      <span>마감 {dueText(r.dueAt)}</span>
                      {r.status === 'OPEN' && <span>지원 {r.applicantCount}명</span>}
                      {r.helper && <span>도우미 {r.helper.nickname}</span>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination
              page={data.page}
              size={data.size}
              total={data.total}
              onChange={(p) => update({ page: String(p) })}
            />
          </>
        )
      )}
    </>
  );
}

function SearchInput({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [keyword, setKeyword] = useState(initial);
  return (
    <input
      placeholder="제목이나 내용으로 검색"
      value={keyword}
      onChange={(e) => setKeyword(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) onSearch(keyword.trim());
      }}
      aria-label="검색어"
    />
  );
}
