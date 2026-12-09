/**
 * [처리 도중 오류] 여러 데이터를 바꾸는 작업 중간에 실패하면 전부 되돌려지는지 확인한다.
 *
 * 포인트 서비스(credit/debit)를 감싸서, 지정한 장부 유형을 기록하려는 순간 오류를 던지게 한다.
 * 이 시점에는 이미 같은 트랜잭션에서 요청 상태가 바뀐 뒤이므로,
 * 롤백이 제대로 되지 않으면 "상태는 바뀌었는데 포인트는 안 움직인" 데이터가 남는다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LedgerType } from '@prisma/client';

const fault = vi.hoisted(() => ({ failOn: null as LedgerType | null }));

vi.mock('../src/modules/points/points.service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/modules/points/points.service.js')>();
  const guard =
    (fn: typeof actual.credit): typeof actual.credit =>
    async (tx, change) => {
      if (fault.failOn === change.type) throw new Error(`주입된 오류: ${change.type} 기록 실패`);
      return fn(tx, change);
    };
  return { ...actual, credit: guard(actual.credit), debit: guard(actual.debit) };
});

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/lib/prisma.js');
const { createAdminAndLogin, signupAndLogin } = await import('./helpers/auth.js');
const { createMatchedRequest, createRequest, validRequestBody } =
  await import('./helpers/requests.js');

const app = createApp();
const balanceOf = async (userId: number) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).pointBalance;
const statusOf = async (id: number) =>
  (await prisma.helpRequest.findUniqueOrThrow({ where: { id } })).status;

afterEach(() => {
  fault.failOn = null;
});

describe('처리 도중 오류 시 롤백', () => {
  it('요청 등록 중 포인트 차감이 실패하면 요청도 만들어지지 않는다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    fault.failOn = 'HOLD';

    const res = await agent.post('/api/requests').send(validRequestBody());
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(await prisma.helpRequest.count()).toBe(0);
    expect(await balanceOf(user.id)).toBe(1000);
  });

  it('완료 확인 중 지급이 실패하면 상태는 SUBMITTED로 남고, 다시 시도하면 정상 처리된다', async () => {
    const alice = await signupAndLogin(app, 'Alice');
    const bob = await signupAndLogin(app, 'Bob');
    const r = await createMatchedRequest(alice.agent, bob.agent, { rewardPoints: 200 });
    await bob.agent.post(`/api/requests/${r.id}/submit`);

    fault.failOn = 'PAYOUT';
    const failed = await alice.agent.post(`/api/requests/${r.id}/confirm`);
    expect(failed.status).toBe(500);
    expect(await statusOf(r.id)).toBe('SUBMITTED'); // COMPLETED로 바뀐 것이 되돌려짐
    expect(await balanceOf(bob.user.id)).toBe(1000);
    expect(await prisma.pointLedger.count({ where: { type: 'PAYOUT' } })).toBe(0);

    fault.failOn = null;
    const retried = await alice.agent.post(`/api/requests/${r.id}/confirm`);
    expect(retried.status).toBe(200);
    expect(await balanceOf(bob.user.id)).toBe(1200);
  });

  it('취소 중 환불이 실패하면 요청과 지원서 상태가 모두 그대로 남는다', async () => {
    const alice = await signupAndLogin(app, 'Alice');
    const bob = await signupAndLogin(app, 'Bob');
    const r = await createRequest(alice.agent, { rewardPoints: 300 });
    await bob.agent.post(`/api/requests/${r.id}/applications`).send({ message: '지원합니다' });

    fault.failOn = 'REFUND';
    const res = await alice.agent.post(`/api/requests/${r.id}/cancel`);
    expect(res.status).toBe(500);
    expect(await statusOf(r.id)).toBe('OPEN');
    expect((await prisma.application.findFirstOrThrow()).status).toBe('APPLIED');
    expect(await balanceOf(alice.user.id)).toBe(700);
  });

  it('분쟁 판정 중 지급이 실패하면 분쟁과 요청이 판정 전 상태로 남는다', async () => {
    const alice = await signupAndLogin(app, 'Alice');
    const bob = await signupAndLogin(app, 'Bob');
    const admin = await createAdminAndLogin(app);
    const r = await createMatchedRequest(alice.agent, bob.agent);
    const d = await alice.agent
      .post(`/api/requests/${r.id}/dispute`)
      .send({ reason: '약속을 지키지 않았어요' });

    fault.failOn = 'PAYOUT';
    const res = await admin.agent
      .post(`/api/admin/disputes/${d.body.dispute.id}/resolve`)
      .send({ resolution: 'PAY_HELPER', note: '도우미 지급으로 판정' });
    expect(res.status).toBe(500);
    expect(await statusOf(r.id)).toBe('DISPUTED');
    const dispute = await prisma.dispute.findUniqueOrThrow({ where: { id: d.body.dispute.id } });
    expect(dispute).toMatchObject({ status: 'OPEN', resolution: null, resolvedById: null });
  });
});
