import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAdminAndLogin, signupAndLogin } from './helpers/auth.js';
import { createMatchedRequest } from './helpers/requests.js';

const app = createApp();

const balanceOf = async (userId: number) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).pointBalance;

async function disputed(reward = 300) {
  const alice = await signupAndLogin(app, 'Alice');
  const bob = await signupAndLogin(app, 'Bob');
  const admin = await createAdminAndLogin(app);
  const r = await createMatchedRequest(alice.agent, bob.agent, { rewardPoints: reward });
  const d = await alice.agent
    .post(`/api/requests/${r.id}/dispute`)
    .send({ reason: '약속을 지키지 않았어요' });
  return { alice, bob, admin, r, disputeId: d.body.dispute.id as number };
}

describe('관리자 분쟁 처리', () => {
  it('[정상] 분쟁 목록에서 요청자·도우미 정보와 함께 조회된다', async () => {
    const { admin, r } = await disputed();
    const res = await admin.agent.get('/api/admin/disputes?status=OPEN');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].request).toMatchObject({
      id: r.id,
      requester: { nickname: 'Alice' },
      helper: { nickname: 'Bob' },
    });
  });

  it('[정상] 도우미 지급으로 판정하면 보상이 도우미에게 간다', async () => {
    const { alice, bob, admin, r, disputeId } = await disputed(300);
    const res = await admin.agent
      .post(`/api/admin/disputes/${disputeId}/resolve`)
      .send({ resolution: 'PAY_HELPER', note: '작업 완료 사진을 확인함' });

    expect(res.status).toBe(200);
    expect(res.body.dispute).toMatchObject({
      status: 'RESOLVED',
      resolution: 'PAY_HELPER',
      resolvedById: admin.user.id,
    });
    expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'RESOLVED',
    );
    expect(await balanceOf(bob.user.id)).toBe(1300);
    expect(await balanceOf(alice.user.id)).toBe(700);
  });

  it('[정상] 요청자 환불로 판정하면 보상이 요청자에게 돌아간다', async () => {
    const { alice, bob, admin, disputeId } = await disputed(300);
    await admin.agent
      .post(`/api/admin/disputes/${disputeId}/resolve`)
      .send({ resolution: 'REFUND_REQUESTER', note: '도우미가 나타나지 않음' });
    expect(await balanceOf(alice.user.id)).toBe(1000);
    expect(await balanceOf(bob.user.id)).toBe(1000);
  });

  it('[권한] 학생은 분쟁 목록을 보거나 판정할 수 없다 (API를 직접 호출해도 403)', async () => {
    const { alice, bob, disputeId } = await disputed();
    expect((await alice.agent.get('/api/admin/disputes')).status).toBe(403);
    const res = await bob.agent
      .post(`/api/admin/disputes/${disputeId}/resolve`)
      .send({ resolution: 'PAY_HELPER', note: '제가 이겼다고 할게요' });
    expect(res.status).toBe(403);
    expect((await prisma.dispute.findUniqueOrThrow({ where: { id: disputeId } })).status).toBe(
      'OPEN',
    );
    expect(await balanceOf(bob.user.id)).toBe(1000);
  });

  it('[입력 오류] 판정 값이 잘못되거나 사유가 없으면 400', async () => {
    const { admin, disputeId } = await disputed();
    expect(
      (
        await admin.agent
          .post(`/api/admin/disputes/${disputeId}/resolve`)
          .send({ resolution: 'SPLIT', note: '반반 나눔' })
      ).status,
    ).toBe(400);
    expect(
      (
        await admin.agent
          .post(`/api/admin/disputes/${disputeId}/resolve`)
          .send({ resolution: 'PAY_HELPER' })
      ).status,
    ).toBe(400);
    expect(
      (
        await admin.agent
          .post('/api/admin/disputes/9999/resolve')
          .send({ resolution: 'PAY_HELPER', note: '없는 분쟁' })
      ).status,
    ).toBe(404);
  });

  it('[중복 요청] 두 관리자가 동시에 다른 판정을 내려도 한 번만 처리된다', async () => {
    const { alice, bob, admin, disputeId } = await disputed(300);
    const admin2 = await createAdminAndLogin(app, 'Admin2');
    const results = await Promise.all([
      admin.agent
        .post(`/api/admin/disputes/${disputeId}/resolve`)
        .send({ resolution: 'PAY_HELPER', note: '관리자1 판정' }),
      admin2.agent
        .post(`/api/admin/disputes/${disputeId}/resolve`)
        .send({ resolution: 'REFUND_REQUESTER', note: '관리자2 판정' }),
    ]);
    expect(results.map((x) => x.status).sort()).toEqual([200, 409]);
    const paid = await prisma.pointLedger.count({ where: { type: { in: ['PAYOUT', 'REFUND'] } } });
    expect(paid).toBe(1);
    expect((await balanceOf(alice.user.id)) + (await balanceOf(bob.user.id))).toBe(2000);
  });
});
