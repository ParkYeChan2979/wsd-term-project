import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { signupAndLogin } from './helpers/auth.js';
import { createMatchedRequest } from './helpers/requests.js';

const app = createApp();

const balanceOf = async (userId: number) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).pointBalance;
const statusOf = async (id: number) =>
  (await prisma.helpRequest.findUniqueOrThrow({ where: { id } })).status;

async function setup(reward = 200) {
  const alice = await signupAndLogin(app, 'Alice'); // 요청자
  const bob = await signupAndLogin(app, 'Bob'); // 도우미
  const eve = await signupAndLogin(app, 'Eve'); // 제3자
  const r = await createMatchedRequest(alice.agent, bob.agent, { rewardPoints: reward });
  return { alice, bob, eve, r };
}

describe('완료 보고', () => {
  it('[정상] 선택된 도우미가 완료를 보고하면 SUBMITTED가 된다', async () => {
    const { bob, r } = await setup();
    const res = await bob.agent.post(`/api/requests/${r.id}/submit`);
    expect(res.status).toBe(200);
    expect(await statusOf(r.id)).toBe('SUBMITTED');
  });

  it('[권한] 요청자나 제3자는 완료를 보고할 수 없다', async () => {
    const { alice, eve, r } = await setup();
    expect((await alice.agent.post(`/api/requests/${r.id}/submit`)).status).toBe(403);
    expect((await eve.agent.post(`/api/requests/${r.id}/submit`)).status).toBe(403);
    expect(await statusOf(r.id)).toBe('MATCHED');
  });

  it('[상태 오류] 이미 보고한 요청을 다시 보고하면 409', async () => {
    const { bob, r } = await setup();
    await bob.agent.post(`/api/requests/${r.id}/submit`);
    expect((await bob.agent.post(`/api/requests/${r.id}/submit`)).status).toBe(409);
  });
});

describe('완료 확인 (포인트 지급)', () => {
  it('[정상] 요청자가 확인하면 COMPLETED가 되고 보상이 도우미에게 지급된다', async () => {
    const { alice, bob, r } = await setup(200);
    await bob.agent.post(`/api/requests/${r.id}/submit`);

    const res = await alice.agent.post(`/api/requests/${r.id}/confirm`);
    expect(res.status).toBe(200);
    expect(res.body.result).toMatchObject({ status: 'COMPLETED', paid: 200, helperBalance: 1200 });

    expect(await statusOf(r.id)).toBe('COMPLETED');
    expect(await balanceOf(alice.user.id)).toBe(800);
    expect(await balanceOf(bob.user.id)).toBe(1200);
    const payout = await prisma.pointLedger.findFirstOrThrow({ where: { type: 'PAYOUT' } });
    expect(payout).toMatchObject({
      userId: bob.user.id,
      requestId: r.id,
      amount: 200,
      balanceAfter: 1200,
    });

    // 화면에서 다시 조회했을 때도 결과가 보인다
    const detail = await alice.agent.get(`/api/requests/${r.id}`);
    expect(detail.body.request.statusLabel).toBe('완료');
  });

  it('[권한] 도우미 본인이나 제3자는 완료를 확인(=지급)할 수 없다', async () => {
    const { bob, eve, r } = await setup();
    await bob.agent.post(`/api/requests/${r.id}/submit`);
    expect((await bob.agent.post(`/api/requests/${r.id}/confirm`)).status).toBe(403);
    expect((await eve.agent.post(`/api/requests/${r.id}/confirm`)).status).toBe(403);
    expect(await statusOf(r.id)).toBe('SUBMITTED');
    expect(await balanceOf(bob.user.id)).toBe(1000);
  });

  it('[상태 오류] 완료 보고 전에는 확인할 수 없다', async () => {
    const { alice, bob, r } = await setup();
    const res = await alice.agent.post(`/api/requests/${r.id}/confirm`);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('완료 확인 대기');
    expect(await balanceOf(bob.user.id)).toBe(1000);
  });

  it('[중복 요청] 완료 확인을 동시에 5번 보내도 포인트는 한 번만 지급된다', async () => {
    const { alice, bob, r } = await setup(200);
    await bob.agent.post(`/api/requests/${r.id}/submit`);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => alice.agent.post(`/api/requests/${r.id}/confirm`)),
    );
    expect(results.filter((x) => x.status === 200)).toHaveLength(1);
    expect(results.filter((x) => x.status === 409)).toHaveLength(4);
    expect(await prisma.pointLedger.count({ where: { type: 'PAYOUT' } })).toBe(1);
    expect(await balanceOf(bob.user.id)).toBe(1200);
  });

  it('[상태 오류] 완료된 요청에는 어떤 변경도 할 수 없다', async () => {
    const { alice, bob, r } = await setup();
    await bob.agent.post(`/api/requests/${r.id}/submit`);
    await alice.agent.post(`/api/requests/${r.id}/confirm`);

    expect((await alice.agent.post(`/api/requests/${r.id}/confirm`)).status).toBe(409);
    expect((await alice.agent.post(`/api/requests/${r.id}/cancel`)).status).toBe(409);
    expect(
      (
        await alice.agent
          .post(`/api/requests/${r.id}/dispute`)
          .send({ reason: '마음이 바뀌었어요' })
      ).status,
    ).toBe(409);
  });
});

describe('분쟁 제기', () => {
  it('[정상] 진행 중인 요청에 요청자가 분쟁을 제기하면 DISPUTED가 되고 포인트는 계속 묶인다', async () => {
    const { alice, bob, r } = await setup(200);
    const res = await alice.agent
      .post(`/api/requests/${r.id}/dispute`)
      .send({ reason: '약속한 시간에 오지 않았어요' });
    expect(res.status).toBe(201);
    expect(res.body.dispute).toMatchObject({ status: 'OPEN', openedById: alice.user.id });
    expect(await statusOf(r.id)).toBe('DISPUTED');
    expect(await balanceOf(alice.user.id)).toBe(800);
    expect(await balanceOf(bob.user.id)).toBe(1000);
  });

  it('[정상] 도우미도 완료 보고 후 확인을 받지 못하면 분쟁을 제기할 수 있다', async () => {
    const { bob, r } = await setup();
    await bob.agent.post(`/api/requests/${r.id}/submit`);
    const res = await bob.agent
      .post(`/api/requests/${r.id}/dispute`)
      .send({ reason: '도와드렸는데 확인을 안 해 주세요' });
    expect(res.status).toBe(201);
  });

  it('[권한] 제3자는 분쟁을 제기할 수 없다', async () => {
    const { eve, r } = await setup();
    const res = await eve.agent
      .post(`/api/requests/${r.id}/dispute`)
      .send({ reason: '그냥 신고합니다' });
    expect(res.status).toBe(403);
    expect(await prisma.dispute.count()).toBe(0);
  });

  it('[입력 오류] 사유가 너무 짧으면 400', async () => {
    const { alice, r } = await setup();
    expect(
      (await alice.agent.post(`/api/requests/${r.id}/dispute`).send({ reason: '싫음' })).status,
    ).toBe(400);
  });

  it('[중복 요청] 요청자와 도우미가 동시에 분쟁을 제기해도 분쟁은 하나만 생긴다', async () => {
    const { alice, bob, r } = await setup();
    const results = await Promise.all([
      alice.agent.post(`/api/requests/${r.id}/dispute`).send({ reason: '요청자 측 분쟁 사유' }),
      bob.agent.post(`/api/requests/${r.id}/dispute`).send({ reason: '도우미 측 분쟁 사유' }),
    ]);
    expect(results.map((x) => x.status).sort()).toEqual([201, 409]);
    expect(await prisma.dispute.count()).toBe(1);
  });

  it('[상태 오류] 분쟁 중에는 완료 보고·확인을 할 수 없다', async () => {
    const { alice, bob, r } = await setup();
    await alice.agent
      .post(`/api/requests/${r.id}/dispute`)
      .send({ reason: '약속한 시간에 오지 않았어요' });
    expect((await bob.agent.post(`/api/requests/${r.id}/submit`)).status).toBe(409);
    expect((await alice.agent.post(`/api/requests/${r.id}/confirm`)).status).toBe(409);
  });
});
