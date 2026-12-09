import { prisma } from '../../lib/prisma.js';
import { duplicate, forbidden, invalidState, notFound } from '../../lib/errors.js';
import type { AuthUser } from '../../types/express.js';
import { assertStatus, lockRequest } from '../requests/request.policy.js';
import type { ApplyInput } from './applications.schemas.js';

const applicationSelect = {
  id: true,
  requestId: true,
  message: true,
  status: true,
  createdAt: true,
  applicant: { select: { id: true, nickname: true } },
} as const;

/**
 * 지원: 본인 요청이 아니고, 모집 중이며, 마감 전이고, 아직 지원한 적이 없을 때만 가능하다.
 * 요청 행을 잠그므로 "도우미 선택"과 동시에 와도 선택이 끝난 뒤의 상태를 보고 판단한다.
 */
export async function apply(requestId: number, viewer: AuthUser, input: ApplyInput) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, requestId);
    if (r.requesterId === viewer.id) throw forbidden('본인이 등록한 요청에는 지원할 수 없습니다.');
    assertStatus(r.status, ['OPEN'], '지원');
    if (r.dueAt.getTime() <= Date.now()) {
      throw invalidState('마감 시각이 지난 요청에는 지원할 수 없습니다.');
    }

    const existing = await tx.application.findUnique({
      where: { requestId_applicantId: { requestId, applicantId: viewer.id } },
    });
    if (existing) {
      throw duplicate(
        existing.status === 'WITHDRAWN'
          ? '철회한 요청에는 다시 지원할 수 없습니다.'
          : '이미 지원한 요청입니다.',
      );
    }

    // 검사를 통과해도 동시에 두 번 지원하면 UNIQUE(request_id, applicant_id)가 하나만 남긴다.
    return tx.application.create({
      data: { requestId, applicantId: viewer.id, message: input.message },
      select: applicationSelect,
    });
  });
}

/** 지원 철회: 지원자 본인, 아직 대기(APPLIED) 중일 때만 가능하다. */
export async function withdraw(applicationId: number, viewer: AuthUser) {
  const found = await prisma.application.findUnique({ where: { id: applicationId } });
  if (!found) throw notFound('지원서를 찾을 수 없습니다.');
  if (found.applicantId !== viewer.id) throw forbidden('본인의 지원만 철회할 수 있습니다.');

  return prisma.$transaction(async (tx) => {
    await lockRequest(tx, found.requestId);
    // 잠금을 얻은 뒤 다시 읽어야 그 사이 선택·거절된 경우를 놓치지 않는다.
    const current = await tx.application.findUniqueOrThrow({ where: { id: applicationId } });
    if (current.status !== 'APPLIED') {
      throw invalidState(
        '대기 중인 지원만 철회할 수 있습니다. 이미 선택되었거나 거절된 지원입니다.',
      );
    }
    return tx.application.update({
      where: { id: applicationId },
      data: { status: 'WITHDRAWN' },
      select: applicationSelect,
    });
  });
}

/**
 * 도우미 선택: 요청자 본인, 모집 중, 대기 중인 지원서일 때만 가능하다. 한 트랜잭션에서
 *   (1) 요청 MATCHED + 도우미 지정 (2) 선택한 지원서 SELECTED (3) 나머지 대기 지원서 REJECTED
 * 셋 중 하나라도 실패하면 모두 되돌려져 "요청은 매칭됐는데 지원서는 대기 중" 같은 상태가 남지 않는다.
 */
export async function selectHelper(requestId: number, viewer: AuthUser, applicationId: number) {
  return prisma.$transaction(async (tx) => {
    const r = await lockRequest(tx, requestId);
    if (r.requesterId !== viewer.id)
      throw forbidden('본인이 등록한 요청의 도우미만 선택할 수 있습니다.');
    assertStatus(r.status, ['OPEN'], '도우미 선택');

    const application = await tx.application.findUnique({ where: { id: applicationId } });
    if (!application || application.requestId !== requestId) {
      throw notFound('이 요청에 대한 지원서를 찾을 수 없습니다.');
    }
    if (application.status !== 'APPLIED') {
      throw invalidState(
        '대기 중인 지원서만 선택할 수 있습니다. (철회되었거나 이미 처리된 지원서)',
      );
    }

    await tx.helpRequest.update({
      where: { id: requestId },
      data: { status: 'MATCHED', helperId: application.applicantId },
    });
    await tx.application.update({ where: { id: applicationId }, data: { status: 'SELECTED' } });
    await tx.application.updateMany({
      where: { requestId, status: 'APPLIED', id: { not: applicationId } },
      data: { status: 'REJECTED' },
    });

    return { requestId, helperId: application.applicantId, applicationId };
  });
}
