import { prisma } from '../../lib/prisma.js';
import { HELD_STATUSES, STATUS_LABEL } from '../requests/request.policy.js';
import { toRequestDto } from '../requests/requests.service.js';

const userSummary = { select: { id: true, nickname: true } } as const;

export async function myRequests(userId: number) {
  const items = await prisma.helpRequest.findMany({
    where: { requesterId: userId },
    orderBy: { createdAt: 'desc' },
    include: {
      requester: userSummary,
      helper: userSummary,
      _count: { select: { applications: { where: { status: 'APPLIED' } } } },
    },
  });
  return { items: items.map(toRequestDto) };
}

export async function myApplications(userId: number) {
  const items = await prisma.application.findMany({
    where: { applicantId: userId },
    orderBy: { createdAt: 'desc' },
    include: {
      request: {
        select: { id: true, title: true, rewardPoints: true, status: true, requester: userSummary },
      },
    },
  });
  return {
    items: items.map((a) => ({
      id: a.id,
      message: a.message,
      status: a.status,
      createdAt: a.createdAt,
      request: { ...a.request, statusLabel: STATUS_LABEL[a.request.status] },
    })),
  };
}

/** 포인트 장부와 요약: 사용 가능 잔액, 진행 중 요청에 묶인 포인트 */
export async function myLedger(userId: number) {
  const [user, held, entries] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { pointBalance: true } }),
    prisma.helpRequest.aggregate({
      _sum: { rewardPoints: true },
      where: { requesterId: userId, status: { in: [...HELD_STATUSES] } },
    }),
    prisma.pointLedger.findMany({
      where: { userId },
      orderBy: { id: 'desc' },
      take: 100,
      include: { request: { select: { id: true, title: true } } },
    }),
  ]);
  return {
    balance: user.pointBalance,
    held: held._sum.rewardPoints ?? 0,
    entries: entries.map((e) => ({
      id: e.id,
      type: e.type,
      amount: e.amount,
      balanceAfter: e.balanceAfter,
      createdAt: e.createdAt,
      request: e.request,
    })),
  };
}
