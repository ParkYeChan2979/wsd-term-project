import { expect } from 'vitest';
import { prisma } from '../../src/lib/prisma.js';
import { HELD_STATUSES } from '../../src/modules/requests/request.policy.js';

/**
 * 포인트 불변식: 모든 사용자 잔액 + 진행 중 요청에 묶인 포인트 = 발급된 포인트(가입 보너스) 총액.
 * 포인트가 이중 지급되거나 사라지면 이 식이 깨진다.
 * 또한 각 사용자의 잔액은 그 사용자 장부 금액의 합과 같아야 한다.
 */
export async function expectPointInvariant() {
  const [balances, held, issued] = await Promise.all([
    prisma.user.aggregate({ _sum: { pointBalance: true } }),
    prisma.helpRequest.aggregate({
      _sum: { rewardPoints: true },
      where: { status: { in: [...HELD_STATUSES] } },
    }),
    prisma.pointLedger.aggregate({ _sum: { amount: true }, where: { type: 'SIGNUP_BONUS' } }),
  ]);
  const total = (balances._sum.pointBalance ?? 0) + (held._sum.rewardPoints ?? 0);
  expect(total, '잔액 합계 + 묶인 포인트 = 발급 총액').toBe(issued._sum.amount ?? 0);

  const users = await prisma.user.findMany({ select: { id: true, pointBalance: true } });
  for (const u of users) {
    const sum = await prisma.pointLedger.aggregate({
      _sum: { amount: true },
      where: { userId: u.id },
    });
    expect(u.pointBalance, `사용자 ${u.id}의 잔액 = 장부 합계`).toBe(sum._sum.amount ?? 0);
  }
}
