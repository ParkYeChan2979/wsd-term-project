/**
 * DB 제약조건은 코드 검사를 빠져나간 버그를 막는 마지막 방어선이다.
 * 애플리케이션을 거치지 않고 DB에 직접 잘못된 데이터를 넣어 거절되는지 확인한다.
 */
import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';

async function seed() {
  const user = await prisma.user.create({
    data: { email: 'a@test.com', nickname: 'A', passwordHash: 'x', pointBalance: 100 },
  });
  await prisma.pointLedger.create({
    data: { userId: user.id, type: 'SIGNUP_BONUS', amount: 100, balanceAfter: 100 },
  });
  return user;
}

describe('DB 제약조건', () => {
  it('잔액을 음수로 만들 수 없다 (CHECK)', async () => {
    const user = await seed();
    await expect(
      prisma.user.update({ where: { id: user.id }, data: { pointBalance: -1 } }),
    ).rejects.toThrow(/users_point_balance_non_negative/);
  });

  it('보상 포인트는 10~1000 범위 밖으로 저장할 수 없다 (CHECK)', async () => {
    const user = await seed();
    await expect(
      prisma.helpRequest.create({
        data: {
          requesterId: user.id,
          title: 't',
          description: 'd',
          category: 'ETC',
          rewardPoints: 5000,
          dueAt: new Date(Date.now() + 3600_000),
        },
      }),
    ).rejects.toThrow(/help_requests_reward_points_range/);
  });

  it('같은 요청에 PAYOUT을 두 번 기록할 수 없다 (UNIQUE: 이중 지급 방지)', async () => {
    const user = await seed();
    // 직접 넣는 기록이 불변식을 깨지 않도록, 확인이 끝나면 트랜잭션째 되돌린다.
    const rollback = new Error('rollback');
    const result = await prisma
      .$transaction(async (tx) => {
        const req = await tx.helpRequest.create({
          data: {
            requesterId: user.id,
            title: 't',
            description: 'd',
            category: 'ETC',
            rewardPoints: 10,
            dueAt: new Date(Date.now() + 3600_000),
            status: 'RESOLVED',
          },
        });
        const entry = {
          userId: user.id,
          requestId: req.id,
          type: 'PAYOUT' as const,
          amount: 10,
          balanceAfter: 110,
        };
        await tx.pointLedger.create({ data: entry });
        const err = await tx.pointLedger.create({ data: entry }).catch((e: unknown) => e);
        expect(err).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
        expect((err as Prisma.PrismaClientKnownRequestError).code).toBe('P2002');
        throw rollback;
      })
      .catch((e: unknown) => e);
    expect(result).toBe(rollback);
    expect(await prisma.helpRequest.count()).toBe(0);
  });

  it('장부 기록은 고칠 수 없다 (트리거: 추가만 허용)', async () => {
    const user = await seed();
    await expect(
      prisma.pointLedger.updateMany({ where: { userId: user.id }, data: { amount: 999 } }),
    ).rejects.toThrow(/append-only/);
    const [entry] = await prisma.pointLedger.findMany({ where: { userId: user.id } });
    expect(entry?.amount).toBe(100);
  });

  it('장부 기록은 지울 수 없다 (트리거: 추가만 허용)', async () => {
    const user = await seed();
    await expect(prisma.pointLedger.deleteMany({ where: { userId: user.id } })).rejects.toThrow(
      /append-only/,
    );
    expect(await prisma.pointLedger.count()).toBe(1);
  });
});
