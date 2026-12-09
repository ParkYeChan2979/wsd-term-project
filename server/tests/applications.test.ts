import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAdminAndLogin, signupAndLogin } from './helpers/auth.js';
import { createRequest } from './helpers/requests.js';

const app = createApp();

async function setup() {
  const alice = await signupAndLogin(app, 'Alice'); // 요청자
  const bob = await signupAndLogin(app, 'Bob'); // 지원자 1
  const carol = await signupAndLogin(app, 'Carol'); // 지원자 2
  const r = await createRequest(alice.agent);
  return { alice, bob, carol, r };
}

const apply = (
  agent: Awaited<ReturnType<typeof signupAndLogin>>['agent'],
  id: number,
  message = '도와드릴게요!',
) => agent.post(`/api/requests/${id}/applications`).send({ message });

describe('지원', () => {
  it('[정상] 지원하면 요청자는 지원서 목록을, 지원자는 자기 지원만 본다', async () => {
    const { alice, bob, carol, r } = await setup();
    const res = await apply(bob.agent, r.id);
    expect(res.status).toBe(201);
    expect(res.body.application).toMatchObject({
      status: 'APPLIED',
      applicant: { nickname: 'Bob' },
    });

    const asOwner = await alice.agent.get(`/api/requests/${r.id}`);
    expect(asOwner.body.request.applications).toHaveLength(1);
    expect(asOwner.body.request.applicantCount).toBe(1);

    const asBob = await bob.agent.get(`/api/requests/${r.id}`);
    expect(asBob.body.request.applications).toBeUndefined();
    expect(asBob.body.request.myApplication.status).toBe('APPLIED');
    expect(asBob.body.request.actions).toMatchObject({ apply: false, withdraw: true });

    const asCarol = await carol.agent.get(`/api/requests/${r.id}`);
    expect(asCarol.body.request.applications).toBeUndefined();
    expect(asCarol.body.request.myApplication).toBeNull();
  });

  it('[권한] 본인 요청에는 지원할 수 없다 (403)', async () => {
    const { alice, r } = await setup();
    const res = await apply(alice.agent, r.id);
    expect(res.status).toBe(403);
    expect(await prisma.application.count()).toBe(0);
  });

  it('[권한] 관리자와 비로그인 사용자는 지원할 수 없다', async () => {
    const { r } = await setup();
    const admin = await createAdminAndLogin(app);
    expect((await apply(admin.agent, r.id)).status).toBe(403);
    const anon = await request(app)
      .post(`/api/requests/${r.id}/applications`)
      .send({ message: 'hi' });
    expect(anon.status).toBe(401);
  });

  it('[입력 오류] 메시지가 비어 있으면 400', async () => {
    const { bob, r } = await setup();
    const res = await apply(bob.agent, r.id, '   ');
    expect(res.status).toBe(400);
  });

  it('[중복] 같은 요청에 두 번 지원하면 409', async () => {
    const { bob, r } = await setup();
    await apply(bob.agent, r.id);
    const again = await apply(bob.agent, r.id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('DUPLICATE');
  });

  it('[중복 요청] 동시에 두 번 지원해도 지원서는 하나만 생긴다', async () => {
    const { bob, r } = await setup();
    const results = await Promise.all([apply(bob.agent, r.id), apply(bob.agent, r.id)]);
    expect(results.map((x) => x.status).sort()).toEqual([201, 409]);
    expect(await prisma.application.count()).toBe(1);
  });

  it('[상태 오류] 취소된 요청이나 마감 시각이 지난 요청에는 지원할 수 없다', async () => {
    const { alice, bob, r } = await setup();
    const r2 = await createRequest(alice.agent);
    await alice.agent.post(`/api/requests/${r.id}/cancel`);
    expect((await apply(bob.agent, r.id)).status).toBe(409);

    await prisma.helpRequest.update({
      where: { id: r2.id },
      data: { dueAt: new Date(Date.now() - 1000) },
    });
    const late = await apply(bob.agent, r2.id);
    expect(late.status).toBe(409);
    expect(late.body.error.message).toContain('마감');
  });
});

describe('지원 철회', () => {
  it('[정상] 대기 중인 지원은 철회할 수 있고, 철회 후 다시 지원할 수는 없다', async () => {
    const { bob, r } = await setup();
    const a = (await apply(bob.agent, r.id)).body.application;
    const res = await bob.agent.post(`/api/applications/${a.id}/withdraw`);
    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe('WITHDRAWN');

    const again = await apply(bob.agent, r.id);
    expect(again.status).toBe(409);
    expect(again.body.error.message).toContain('철회');
  });

  it('[권한] 다른 사람의 지원은 철회할 수 없다', async () => {
    const { bob, carol, r } = await setup();
    const a = (await apply(bob.agent, r.id)).body.application;
    const res = await carol.agent.post(`/api/applications/${a.id}/withdraw`);
    expect(res.status).toBe(403);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: a.id } })).status).toBe(
      'APPLIED',
    );
  });

  it('[상태 오류] 이미 선택된 지원은 철회할 수 없다', async () => {
    const { alice, bob, r } = await setup();
    const a = (await apply(bob.agent, r.id)).body.application;
    await alice.agent.post(`/api/requests/${r.id}/select`).send({ applicationId: a.id });
    const res = await bob.agent.post(`/api/applications/${a.id}/withdraw`);
    expect(res.status).toBe(409);
  });

  it('[입력 오류] 없는 지원서는 404', async () => {
    const { bob } = await setup();
    expect((await bob.agent.post('/api/applications/9999/withdraw')).status).toBe(404);
  });
});

describe('도우미 선택', () => {
  it('[정상] 선택하면 요청은 MATCHED, 선택된 지원은 SELECTED, 나머지는 REJECTED가 된다', async () => {
    const { alice, bob, carol, r } = await setup();
    const a1 = (await apply(bob.agent, r.id)).body.application;
    const a2 = (await apply(carol.agent, r.id)).body.application;

    const res = await alice.agent
      .post(`/api/requests/${r.id}/select`)
      .send({ applicationId: a1.id });
    expect(res.status).toBe(200);

    const saved = await prisma.helpRequest.findUniqueOrThrow({ where: { id: r.id } });
    expect(saved.status).toBe('MATCHED');
    expect(saved.helperId).toBe(bob.user.id);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: a1.id } })).status).toBe(
      'SELECTED',
    );
    expect((await prisma.application.findUniqueOrThrow({ where: { id: a2.id } })).status).toBe(
      'REJECTED',
    );

    const asBob = await bob.agent.get(`/api/requests/${r.id}`);
    expect(asBob.body.request.actions.submit).toBe(true);
  });

  it('[권한] 요청자가 아니면 도우미를 선택할 수 없고 아무것도 바뀌지 않는다', async () => {
    const { bob, carol, r } = await setup();
    const a = (await apply(bob.agent, r.id)).body.application;
    const res = await carol.agent
      .post(`/api/requests/${r.id}/select`)
      .send({ applicationId: a.id });
    expect(res.status).toBe(403);
    expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'OPEN',
    );
    expect((await prisma.application.findUniqueOrThrow({ where: { id: a.id } })).status).toBe(
      'APPLIED',
    );
  });

  it('[상태 오류] 철회된 지원서는 선택할 수 없다', async () => {
    const { alice, bob, r } = await setup();
    const a = (await apply(bob.agent, r.id)).body.application;
    await bob.agent.post(`/api/applications/${a.id}/withdraw`);
    const res = await alice.agent
      .post(`/api/requests/${r.id}/select`)
      .send({ applicationId: a.id });
    expect(res.status).toBe(409);
    expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'OPEN',
    );
  });

  it('[입력 오류] 다른 요청의 지원서 ID로는 선택할 수 없다 (404), ID가 없으면 400', async () => {
    const { alice, bob, r } = await setup();
    const other = await createRequest(alice.agent);
    const a = (await apply(bob.agent, other.id)).body.application;
    expect(
      (await alice.agent.post(`/api/requests/${r.id}/select`).send({ applicationId: a.id })).status,
    ).toBe(404);
    expect((await alice.agent.post(`/api/requests/${r.id}/select`).send({})).status).toBe(400);
  });

  it('[중복 요청] 서로 다른 지원자를 동시에 선택해도 한 명만 선택된다', async () => {
    const { alice, bob, carol, r } = await setup();
    const a1 = (await apply(bob.agent, r.id)).body.application;
    const a2 = (await apply(carol.agent, r.id)).body.application;

    const results = await Promise.all([
      alice.agent.post(`/api/requests/${r.id}/select`).send({ applicationId: a1.id }),
      alice.agent.post(`/api/requests/${r.id}/select`).send({ applicationId: a2.id }),
    ]);
    expect(results.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(await prisma.application.count({ where: { status: 'SELECTED' } })).toBe(1);
    expect(await prisma.application.count({ where: { status: 'REJECTED' } })).toBe(1);
  });

  it('[상태 오류] 매칭된 뒤에는 새 지원도, 취소도 할 수 없다', async () => {
    const { alice, bob, carol, r } = await setup();
    const a = (await apply(bob.agent, r.id)).body.application;
    await alice.agent.post(`/api/requests/${r.id}/select`).send({ applicationId: a.id });

    expect((await apply(carol.agent, r.id)).status).toBe(409);
    const cancel = await alice.agent.post(`/api/requests/${r.id}/cancel`);
    expect(cancel.status).toBe(409);
    expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'MATCHED',
    );
  });
});
