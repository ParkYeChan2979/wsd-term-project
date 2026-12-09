import type { RequestStatus } from '@prisma/client';
import type { Tx } from '../../lib/prisma.js';
import { invalidState, notFound } from '../../lib/errors.js';

/** 더 이상 어떤 변경도 허용하지 않는 종료 상태 */
export const TERMINAL_STATUSES: readonly RequestStatus[] = ['COMPLETED', 'CANCELLED', 'RESOLVED'];

/** 포인트가 아직 에스크로에 묶여 있는 상태 (불변식 계산에 사용) */
export const HELD_STATUSES: readonly RequestStatus[] = ['OPEN', 'MATCHED', 'SUBMITTED', 'DISPUTED'];

/** 허용하는 상태 전이. docs/design.md의 상태전이도와 같다. */
export const TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  OPEN: ['MATCHED', 'CANCELLED'],
  MATCHED: ['SUBMITTED', 'DISPUTED'],
  SUBMITTED: ['COMPLETED', 'DISPUTED'],
  DISPUTED: ['RESOLVED'],
  COMPLETED: [],
  CANCELLED: [],
  RESOLVED: [],
};

export function canTransition(from: RequestStatus, to: RequestStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const STATUS_LABEL: Record<RequestStatus, string> = {
  OPEN: '모집 중',
  MATCHED: '진행 중',
  SUBMITTED: '완료 확인 대기',
  COMPLETED: '완료',
  CANCELLED: '취소됨',
  DISPUTED: '분쟁 중',
  RESOLVED: '분쟁 종료',
};

/** 잠금과 함께 읽어 온 요청의 핵심 필드 */
export interface LockedRequest {
  id: number;
  requesterId: number;
  helperId: number | null;
  status: RequestStatus;
  rewardPoints: number;
  dueAt: Date;
}

/**
 * 요청 행을 잠그고(SELECT ... FOR UPDATE) 읽는다. 반드시 트랜잭션 안에서 호출한다.
 *
 * 같은 요청에 대한 다른 트랜잭션은 이 트랜잭션이 끝날 때까지 기다린다.
 * 그래서 "완료 확인"이 동시에 두 번 와도 두 번째 요청은 첫 번째가 바꾼 상태(COMPLETED)를
 * 보게 되고, 상태 검사에서 거절된다.
 */
export async function lockRequest(tx: Tx, id: number): Promise<LockedRequest> {
  const rows = await tx.$queryRaw<LockedRequest[]>`
    SELECT id,
           requester_id  AS "requesterId",
           helper_id     AS "helperId",
           status::text  AS status,
           reward_points AS "rewardPoints",
           due_at        AS "dueAt"
      FROM help_requests
     WHERE id = ${id}
       FOR UPDATE`;
  const request = rows[0];
  if (!request) throw notFound('도움 요청을 찾을 수 없습니다.');
  return request;
}

/** 현재 상태가 허용 목록에 없으면 409로 거절한다. */
export function assertStatus(
  current: RequestStatus,
  allowed: readonly RequestStatus[],
  action: string,
): void {
  if (!allowed.includes(current)) {
    const allowedLabels = allowed.map((s) => `'${STATUS_LABEL[s]}'`).join(', ');
    // action은 명사형(취소, 완료 확인 …)이라 "~할 수 있습니다"로 이어 조사 문제를 피한다.
    throw invalidState(
      `${allowedLabels} 상태에서만 ${action}할 수 있습니다. (현재: ${STATUS_LABEL[current]})`,
    );
  }
}
