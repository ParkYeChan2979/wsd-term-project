import { Link, useSearchParams } from 'react-router';
import { meApi } from '../api/endpoints';
import { useAuth } from '../auth/auth-context';
import { ErrorAlert } from '../components/ErrorAlert';
import { Loading } from '../components/Loading';
import { StatusBadge } from '../components/StatusBadge';
import {
  APPLICATION_LABEL,
  LEDGER_LABEL,
  formatDateTime,
  points,
  signedPoints,
} from '../lib/format';
import { useApi } from '../lib/useApi';

type Tab = 'requests' | 'applications' | 'ledger';
const TABS: { key: Tab; label: string }[] = [
  { key: 'requests', label: '내 요청' },
  { key: 'applications', label: '내 지원' },
  { key: 'ledger', label: '포인트 내역' },
];

export function MyPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: Tab = TABS.some((t) => t.key === requested) ? (requested as Tab) : 'requests';

  return (
    <>
      <div className="page-head">
        <div>
          <h1>내 활동</h1>
          <p>{user?.nickname}님의 요청, 지원, 포인트 기록이에요.</p>
        </div>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? 'active' : ''}
            onClick={() => setParams({ tab: t.key })}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'requests' && <MyRequests />}
      {tab === 'applications' && <MyApplications />}
      {tab === 'ledger' && <MyLedger />}
    </>
  );
}

function MyRequests() {
  const { data, error, loading } = useApi(() => meApi.requests(), 'me:requests');
  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  if (!data?.items.length) return <p className="empty">아직 등록한 요청이 없어요.</p>;
  return (
    <ul className="request-list">
      {data.items.map((r) => (
        <li key={r.id}>
          <Link to={`/requests/${r.id}`} className="request-item">
            <div className="row">
              <StatusBadge status={r.status} />
              <span className="spacer" />
              <span className="reward">{points(r.rewardPoints)}</span>
            </div>
            <h3>{r.title}</h3>
            <div className="request-meta">
              {r.status === 'OPEN' && <span>대기 중인 지원 {r.applicantCount}명</span>}
              {r.helper && <span>도우미 {r.helper.nickname}</span>}
              <span>{formatDateTime(r.createdAt)} 등록</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function MyApplications() {
  const { data, error, loading } = useApi(() => meApi.applications(), 'me:applications');
  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  if (!data?.items.length) return <p className="empty">아직 지원한 요청이 없어요.</p>;
  return (
    <ul className="request-list">
      {data.items.map((a) => (
        <li key={a.id}>
          <Link to={`/requests/${a.request.id}`} className="request-item">
            <div className="row">
              <span className="badge badge-blue">{APPLICATION_LABEL[a.status]}</span>
              <StatusBadge status={a.request.status} />
              <span className="spacer" />
              <span className="reward">{points(a.request.rewardPoints)}</span>
            </div>
            <h3>{a.request.title}</h3>
            <div className="request-meta">
              <span>요청자 {a.request.requester.nickname}</span>
              <span>{formatDateTime(a.createdAt)} 지원</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function MyLedger() {
  const { data, error, loading } = useApi(() => meApi.ledger(), 'me:ledger');
  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  if (!data) return null;
  return (
    <>
      <div className="stat-grid">
        <div className="stat">
          <div className="label">사용 가능한 포인트</div>
          <div className="value">{points(data.balance)}</div>
        </div>
        <div className="stat">
          <div className="label">진행 중 요청에 묶인 포인트</div>
          <div className="value">{points(data.held)}</div>
        </div>
      </div>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>일시</th>
              <th>내용</th>
              <th>관련 요청</th>
              <th style={{ textAlign: 'right' }}>금액</th>
              <th style={{ textAlign: 'right' }}>잔액</th>
            </tr>
          </thead>
          <tbody>
            {data.entries.map((e) => (
              <tr key={e.id}>
                <td className="small muted">{formatDateTime(e.createdAt)}</td>
                <td>{LEDGER_LABEL[e.type]}</td>
                <td>
                  {e.request ? (
                    <Link to={`/requests/${e.request.id}`}>{e.request.title}</Link>
                  ) : (
                    '-'
                  )}
                </td>
                <td
                  style={{ textAlign: 'right' }}
                  className={e.amount > 0 ? 'amount-plus' : 'amount-minus'}
                >
                  {signedPoints(e.amount)}
                </td>
                <td style={{ textAlign: 'right' }}>{points(e.balanceAfter)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
