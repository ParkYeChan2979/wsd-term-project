import type { LedgerType } from '@prisma/client';
import type { Tx } from '../../lib/prisma.js';
import { insufficientPoints } from '../../lib/errors.js';

interface PointChange {
  userId: number;
  amount: number;
  type: LedgerType;
  requestId?: number | null;
}

/**
 * 잔액을 늘리고 장부에 기록한다. 반드시 트랜잭션(tx) 안에서 호출한다.
 * 장부의 UNIQUE(request_id, type) 때문에 같은 요청에 대한 PAYOUT·REFUND가
 * 두 번 기록되려 하면 DB가 거절하고, 트랜잭션 전체가 되돌려진다.
 */
export async function credit(tx: Tx, { userId, amount, type, requestId = null }: PointChange) {
  const user = await tx.user.update({
    where: { id: userId },
    data: { pointBalance: { increment: amount } },
    select: { pointBalance: true },
  });
  await tx.pointLedger.create({
    data: { userId, requestId, type, amount, balanceAfter: user.pointBalance },
  });
  return user.pointBalance;
}

/**
 * 잔액이 충분할 때만 차감하고 장부에 기록한다. 반드시 트랜잭션(tx) 안에서 호출한다.
 *
 * "잔액 확인 → 차감"을 두 번의 쿼리로 나누면 동시에 들어온 두 요청이 모두
 * 확인을 통과할 수 있다. 그래서 조건(잔액 >= 금액)과 차감을 하나의 UPDATE로 실행한다.
 * 조건을 만족하지 못해 바뀐 행이 0개면 잔액 부족이다.
 */
export async function debit(tx: Tx, { userId, amount, type, requestId = null }: PointChange) {
  const result = await tx.user.updateMany({
    where: { id: userId, pointBalance: { gte: amount } },
    data: { pointBalance: { decrement: amount } },
  });
  if (result.count === 0) {
    throw insufficientPoints(`포인트가 부족합니다. (필요: ${amount}P)`);
  }

  const { pointBalance } = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { pointBalance: true },
  });
  await tx.pointLedger.create({
    data: { userId, requestId, type, amount: -amount, balanceAfter: pointBalance },
  });
  return pointBalance;
}
