import { prisma } from '../../lib/prisma.js';
import { forbidden } from '../../lib/errors.js';
import type { AuthUser } from '../../types/express.js';
import { credit } from '../points/points.service.js';
import { assertStatus, lockRequest } from './request.policy.js';

/** 완료 보고: 선택된 도우미 본인, 진행 중(MATCHED)일 때만 가능하다. */
export async function submit(requestId: number, viewer: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, requestId);
    if (r.helperId !== viewer.id) throw forbidden('선택된 도우미만 완료를 보고할 수 있습니다.');
    assertStatus(r.status, ['MATCHED'], '완료 보고');

    return tx.helpRequest.update({
      where: { id: requestId },
      data: { status: 'SUBMITTED' },
      select: { id: true, status: true },
    });
  });
}

/**
 * 완료 확인: 요청자 본인, 완료 확인 대기(SUBMITTED)일 때만 가능하다. 한 트랜잭션에서
 *   (1) 요청 COMPLETED (2) 묶여 있던 보상을 도우미 잔액에 지급 (3) 장부에 PAYOUT 기록
 *
 * 이중 지급 방지
 *   - 1차: 요청 행 잠금. 동시에 두 번 확인해도 두 번째는 COMPLETED 상태를 보고 409로 거절된다.
 *   - 2차: 장부 UNIQUE(request_id, type). 코드 검사를 빠져나가도 PAYOUT은 한 번만 기록된다.
 */
export async function confirm(requestId: number, viewer: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, requestId);
    if (r.requesterId !== viewer.id) throw forbidden('요청자만 완료를 확인할 수 있습니다.');
    assertStatus(r.status, ['SUBMITTED'], '완료 확인');

    await tx.helpRequest.update({ where: { id: requestId }, data: { status: 'COMPLETED' } });
    const helperBalance = await credit(tx, {
      userId: r.helperId!,
      amount: r.rewardPoints,
      type: 'PAYOUT',
      requestId,
    });

    return { id: requestId, status: 'COMPLETED' as const, paid: r.rewardPoints, helperBalance };
  });
}

/**
 * 분쟁 제기: 요청자 또는 도우미, 진행 중이거나 확인 대기일 때만 가능하다. 요청당 1건.
 * 분쟁 중에는 포인트가 계속 묶여 있고, 관리자의 판정으로만 지급 또는 환불된다.
 */
export async function openDispute(requestId: number, viewer: AuthUser, reason: string) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, requestId);
    if (r.requesterId !== viewer.id && r.helperId !== viewer.id) {
      throw forbidden('요청자나 도우미만 분쟁을 제기할 수 있습니다.');
    }
    assertStatus(r.status, ['MATCHED', 'SUBMITTED'], '분쟁 제기');

    await tx.helpRequest.update({ where: { id: requestId }, data: { status: 'DISPUTED' } });
    return tx.dispute.create({
      data: { requestId, openedById: viewer.id, reason },
    });
  });
}
