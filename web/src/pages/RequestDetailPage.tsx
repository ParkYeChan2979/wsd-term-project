import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { applicationsApi, requestsApi } from '../api/endpoints';
import type { RequestDetail, RequestStatus } from '../api/types';
import { useAuth } from '../auth/auth-context';
import { ErrorAlert } from '../components/ErrorAlert';
import { Loading } from '../components/Loading';
import { StatusBadge } from '../components/StatusBadge';
import { APPLICATION_LABEL, CATEGORY_LABEL, dueText, formatDateTime, points } from '../lib/format';
import { useApi } from '../lib/useApi';

const FLOW: RequestStatus[] = ['OPEN', 'MATCHED', 'SUBMITTED', 'COMPLETED'];
const FLOW_LABEL = ['모집', '진행', '확인 대기', '완료'];

/** 다른 요청으로 이동하면 입력 중이던 지원 메시지·안내 문구가 남지 않도록 요청마다 새로 그린다. */
export function RequestDetailPage() {
  const { id } = useParams();
  return <RequestDetailView key={id} id={Number(id)} />;
}

function RequestDetailView({ id }: { id: number }) {
  const { refresh } = useAuth();
  const { data, error, loading, reload } = useApi(() => requestsApi.get(id), `request:${id}`);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /**
   * 버튼 작업 공통 처리: 처리 중에는 모든 버튼을 막아 중복 클릭을 줄이고,
   * 끝나면 서버에서 다시 읽어 새로고침 없이도 저장 결과를 보여준다.
   * (중복 요청의 최종 방어는 서버의 행 잠금과 상태 검사다.)
   */
  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
    } catch (err) {
      setActionError(err);
    } finally {
      await Promise.all([reload(), refresh()]);
      setBusy(false);
    }
  };

  if (loading && !data) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  if (!data) return null;
  const r = data.request;

  return (
    <>
      <p className="small">
        <Link to="/">← 목록으로</Link>
      </p>
      <div className="detail-grid">
        <section>
          <div className="card">
            <div className="row">
              <StatusBadge status={r.status} />
              <span className="badge badge-outline">{CATEGORY_LABEL[r.category]}</span>
              <span className="spacer" />
              <span className="reward" style={{ fontSize: '1.2rem' }}>
                {points(r.rewardPoints)}
              </span>
            </div>
            <h1 style={{ marginTop: 12 }}>{r.title}</h1>
            <StatusFlow status={r.status} />
            <p className="description">{r.description}</p>
            <dl className="kv">
              <dt>요청자</dt>
              <dd>{r.requester.nickname}</dd>
              <dt>도우미</dt>
              <dd>{r.helper?.nickname ?? '아직 없음'}</dd>
              <dt>마감</dt>
              <dd>
                {formatDateTime(r.dueAt)} <span className="muted small">({dueText(r.dueAt)})</span>
              </dd>
              <dt>등록</dt>
              <dd>{formatDateTime(r.createdAt)}</dd>
            </dl>
          </div>

          {r.dispute && <DisputeCard dispute={r.dispute} />}

          {r.applications && (
            <div className="card">
              <h2>지원자 {r.applications.length}명</h2>
              {r.applications.length === 0 ? (
                <p className="muted">아직 지원자가 없어요.</p>
              ) : (
                <div className="stack">
                  {r.applications.map((a) => (
                    <div className="application" key={a.id}>
                      <div className="row">
                        <b>{a.applicant.nickname}</b>
                        <span className="badge badge-gray">{APPLICATION_LABEL[a.status]}</span>
                        <span className="spacer" />
                        {r.actions.select && a.status === 'APPLIED' && (
                          <button
                            className="btn"
                            disabled={busy}
                            onClick={() =>
                              confirm(
                                `${a.applicant.nickname}님을 도우미로 선택할까요? 다른 지원자는 자동으로 선택되지 않음 처리됩니다.`,
                              ) &&
                              run(
                                () => requestsApi.select(r.id, a.id),
                                `${a.applicant.nickname}님을 도우미로 선택했어요.`,
                              )
                            }
                          >
                            도우미로 선택
                          </button>
                        )}
                      </div>
                      <p>{a.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="card">
          <h2>할 수 있는 작업</h2>
          {notice && <div className="alert alert-success">{notice}</div>}
          <ErrorAlert error={actionError} />
          <ActionPanel r={r} busy={busy} run={run} />
        </aside>
      </div>
    </>
  );
}

function StatusFlow({ status }: { status: RequestStatus }) {
  const index = FLOW.indexOf(status);
  if (index === -1) return null;
  return (
    <div className="row small" style={{ margin: '4px 0 16px' }} aria-label="진행 단계">
      {FLOW_LABEL.map((label, i) => (
        <span key={label} className={`badge ${i <= index ? 'badge-green' : 'badge-gray'}`}>
          {i + 1}. {label}
        </span>
      ))}
    </div>
  );
}

function DisputeCard({ dispute }: { dispute: NonNullable<RequestDetail['dispute']> }) {
  return (
    <div className="card">
      <h2>분쟁 {dispute.status === 'OPEN' ? '처리 중' : '판정 완료'}</h2>
      <p>
        <b>사유:</b> {dispute.reason}
      </p>
      {dispute.status === 'RESOLVED' ? (
        <p>
          <b>판정:</b> {dispute.resolution === 'PAY_HELPER' ? '도우미에게 지급' : '요청자에게 환불'}{' '}
          — {dispute.resolutionNote}
        </p>
      ) : (
        <p className="muted small">
          관리자가 확인한 뒤 보상을 도우미에게 지급하거나 요청자에게 환불합니다.
        </p>
      )}
    </div>
  );
}

interface PanelProps {
  r: RequestDetail;
  busy: boolean;
  run: (action: () => Promise<unknown>, success: string) => Promise<void>;
}

function ActionPanel({ r, busy, run }: PanelProps) {
  const { user } = useAuth();
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const a = r.actions;
  const any = Object.values(a).some(Boolean);

  return (
    <div className="stack">
      {a.apply && (
        <div className="stack">
          <label htmlFor="apply-message">지원 메시지</label>
          <textarea
            id="apply-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="언제, 어떻게 도와줄 수 있는지 적어 주세요."
            maxLength={500}
          />
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(() => requestsApi.apply(r.id, message), '지원했어요. 요청자가 선택하면 진행돼요.')
            }
          >
            지원하기
          </button>
        </div>
      )}

      {r.myApplication && (
        <p className="small">
          내 지원 상태: <b>{APPLICATION_LABEL[r.myApplication.status]}</b>
        </p>
      )}
      {a.withdraw && r.myApplication && (
        <button
          className="btn btn-secondary"
          disabled={busy}
          onClick={() =>
            confirm('지원을 철회할까요? 철회하면 이 요청에 다시 지원할 수 없어요.') &&
            run(() => applicationsApi.withdraw(r.myApplication!.id), '지원을 철회했어요.')
          }
        >
          지원 철회
        </button>
      )}

      {a.submit && (
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            run(
              () => requestsApi.submit(r.id),
              '완료를 보고했어요. 요청자가 확인하면 포인트가 지급돼요.',
            )
          }
        >
          도움 완료 보고
        </button>
      )}

      {a.confirm && (
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            confirm(
              `완료를 확인하면 ${points(r.rewardPoints)}가 ${r.helper?.nickname}님에게 지급되고 되돌릴 수 없어요. 확인할까요?`,
            ) &&
            run(
              () => requestsApi.confirm(r.id),
              `완료를 확인했어요. ${points(r.rewardPoints)}가 지급되었어요.`,
            )
          }
        >
          완료 확인 (포인트 지급)
        </button>
      )}

      {a.edit && (
        <Link to={`/requests/${r.id}/edit`} className="btn btn-secondary">
          요청 수정
        </Link>
      )}
      {a.cancel && (
        <button
          className="btn btn-danger"
          disabled={busy}
          onClick={() =>
            confirm(`요청을 취소할까요? 묶어 둔 ${points(r.rewardPoints)}를 돌려받아요.`) &&
            run(
              () => requestsApi.cancel(r.id),
              `요청을 취소하고 ${points(r.rewardPoints)}를 돌려받았어요.`,
            )
          }
        >
          요청 취소
        </button>
      )}

      {a.dispute && (
        <details>
          <summary className="small muted" style={{ cursor: 'pointer' }}>
            문제가 있나요? 분쟁 제기
          </summary>
          <div className="stack" style={{ marginTop: 8 }}>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="무엇이 문제인지 구체적으로 적어 주세요. (5자 이상)"
              maxLength={1000}
              aria-label="분쟁 사유"
            />
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={() =>
                run(
                  () => requestsApi.dispute(r.id, reason),
                  '분쟁을 제기했어요. 관리자가 판정할 때까지 포인트는 묶여 있어요.',
                )
              }
            >
              분쟁 제기
            </button>
          </div>
        </details>
      )}

      {!any && <p className="muted small">{idleMessage(r, user?.role === 'ADMIN')}</p>}
    </div>
  );
}

function idleMessage(r: RequestDetail, isAdmin: boolean): string {
  switch (r.status) {
    case 'OPEN':
      if (isAdmin) return '관리자는 요청을 조회만 할 수 있어요. 분쟁은 분쟁 관리에서 판정해요.';
      return r.myApplication
        ? '요청자가 도우미를 선택할 때까지 기다려 주세요.'
        : '마감되었거나 지원할 수 없는 요청이에요.';
    case 'MATCHED':
      return '도우미가 도움을 진행 중이에요.';
    case 'SUBMITTED':
      return '요청자의 완료 확인을 기다리고 있어요.';
    case 'DISPUTED':
      return isAdmin ? '분쟁 관리 화면에서 판정할 수 있어요.' : '관리자가 분쟁을 검토하고 있어요.';
    default:
      return '종료된 요청이에요. 더 이상 변경할 수 없어요.';
  }
}
