import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { adminApi } from '../api/endpoints';
import type { AdminDispute, DisputeResolution } from '../api/types';
import { ErrorAlert } from '../components/ErrorAlert';
import { Loading } from '../components/Loading';
import { formatDateTime, points } from '../lib/format';
import { useApi } from '../lib/useApi';

export function AdminDisputesPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as 'OPEN' | 'RESOLVED' | null) ?? 'OPEN';
  const { data, error, loading, reload } = useApi(
    () => adminApi.disputes(status),
    `disputes:${status}`,
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>분쟁 관리</h1>
          <p>
            요청자와 도우미 사이의 분쟁을 판정합니다. 판정하면 묶인 포인트가 지급되거나 환불됩니다.
          </p>
        </div>
      </div>
      <div className="tabs">
        <button
          className={status === 'OPEN' ? 'active' : ''}
          onClick={() => setParams({ status: 'OPEN' })}
        >
          처리 대기
        </button>
        <button
          className={status === 'RESOLVED' ? 'active' : ''}
          onClick={() => setParams({ status: 'RESOLVED' })}
        >
          판정 완료
        </button>
      </div>
      <ErrorAlert error={error} />
      {loading && !data ? (
        <Loading />
      ) : !data?.items.length ? (
        <p className="empty">
          {status === 'OPEN' ? '처리할 분쟁이 없어요.' : '판정한 분쟁이 없어요.'}
        </p>
      ) : (
        data.items.map((d) => <DisputeItem key={d.id} d={d} onResolved={reload} />)
      )}
    </>
  );
}

function DisputeItem({ d, onResolved }: { d: AdminDispute; onResolved: () => Promise<void> }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const resolve = async (resolution: DisputeResolution) => {
    const target =
      resolution === 'PAY_HELPER'
        ? `도우미 ${d.request.helper?.nickname}님에게 지급`
        : `요청자 ${d.request.requester.nickname}님에게 환불`;
    if (!confirm(`${points(d.request.rewardPoints)}를 ${target}할까요? 판정은 되돌릴 수 없어요.`))
      return;
    setBusy(true);
    setError(null);
    try {
      await adminApi.resolve(d.id, resolution, note);
      await onResolved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="row">
        <span className={`badge ${d.status === 'OPEN' ? 'badge-red' : 'badge-gray'}`}>
          {d.status === 'OPEN' ? '처리 대기' : '판정 완료'}
        </span>
        <Link to={`/requests/${d.request.id}`}>
          <b>{d.request.title}</b>
        </Link>
        <span className="spacer" />
        <span className="reward">{points(d.request.rewardPoints)}</span>
      </div>
      <dl className="kv" style={{ marginTop: 12 }}>
        <dt>요청자</dt>
        <dd>{d.request.requester.nickname}</dd>
        <dt>도우미</dt>
        <dd>{d.request.helper?.nickname ?? '-'}</dd>
        <dt>제기한 사람</dt>
        <dd>
          {d.openedBy.nickname} · {formatDateTime(d.createdAt)}
        </dd>
        <dt>사유</dt>
        <dd>{d.reason}</dd>
        {d.status === 'RESOLVED' && (
          <>
            <dt>판정</dt>
            <dd>
              {d.resolution === 'PAY_HELPER' ? '도우미에게 지급' : '요청자에게 환불'} —{' '}
              {d.resolutionNote} ({d.resolvedBy?.nickname})
            </dd>
          </>
        )}
      </dl>
      {d.status === 'OPEN' && (
        <div className="stack" style={{ marginTop: 16 }}>
          <ErrorAlert error={error} />
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="판정 사유를 적어 주세요. (5자 이상, 당사자에게 공개됩니다)"
            aria-label="판정 사유"
          />
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => resolve('PAY_HELPER')}>
              도우미에게 지급
            </button>
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => resolve('REFUND_REQUESTER')}
            >
              요청자에게 환불
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
