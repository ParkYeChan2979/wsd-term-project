import type { DisputeStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { notFound } from '../../lib/errors.js';
import type { AuthUser } from '../../types/express.js';
import { credit } from '../points/points.service.js';
import { assertStatus, lockRequest } from '../requests/request.policy.js';
import type { ResolveDisputeInput } from './disputes.schemas.js';

const userSummary = { select: { id: true, nickname: true } } as const;

export async function listDisputes(status?: DisputeStatus) {
  const disputes = await prisma.dispute.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    include: {
      openedBy: userSummary,
      resolvedBy: userSummary,
      request: {
        select: {
          id: true,
          title: true,
          rewardPoints: true,
          status: true,
          requester: userSummary,
          helper: userSummary,
        },
      },
    },
  });
  return { items: disputes };
}

/**
 * 분쟁 판정 (관리자 전용). 한 트랜잭션에서
 *   (1) 요청 RESOLVED (2) 분쟁 RESOLVED + 판정 기록
 *   (3) PAY_HELPER면 도우미에게 지급(PAYOUT), REFUND_REQUESTER면 요청자에게 환불(REFUND) + 장부
 * 요청 행을 잠그므로 두 관리자가 동시에 판정해도 한 번만 처리된다.
 */
export async function resolveDispute(
  disputeId: number,
  admin: AuthUser,
  input: ResolveDisputeInput,
) {
  const found = await prisma.dispute.findUnique({ where: { id: disputeId } });
  if (!found) throw notFound('분쟁을 찾을 수 없습니다.');

  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, found.requestId);
    assertStatus(r.status, ['DISPUTED'], '분쟁 판정');

    await tx.helpRequest.update({ where: { id: r.id }, data: { status: 'RESOLVED' } });
    const dispute = await tx.dispute.update({
      where: { id: disputeId },
      data: {
        status: 'RESOLVED',
        resolution: input.resolution,
        resolutionNote: input.note,
        resolvedById: admin.id,
        resolvedAt: new Date(),
      },
    });

    if (input.resolution === 'PAY_HELPER') {
      await credit(tx, {
        userId: r.helperId!,
        amount: r.rewardPoints,
        type: 'PAYOUT',
        requestId: r.id,
      });
    } else {
      await credit(tx, {
        userId: r.requesterId,
        amount: r.rewardPoints,
        type: 'REFUND',
        requestId: r.id,
      });
    }
    return dispute;
  });
}
