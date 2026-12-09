import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAdminAndLogin, signupAndLogin } from './helpers/auth.js';
import { createRequest, validRequestBody } from './helpers/requests.js';

const app = createApp();

const balanceOf = async (userId: number) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).pointBalance;

describe('도움 요청 등록', () => {
  it('[정상] 등록하면 보상 포인트가 잔액에서 묶이고(HOLD) 장부에 기록된다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    const res = await agent.post('/api/requests').send(validRequestBody({ rewardPoints: 100 }));

    expect(res.status).toBe(201);
    expect(res.body.request).toMatchObject({ status: 'OPEN', rewardPoints: 100 });
    expect(res.body.request.requester).toEqual({ id: user.id, nickname: 'Alice' });
    expect(await balanceOf(user.id)).toBe(900);

    const hold = await prisma.pointLedger.findFirstOrThrow({ where: { type: 'HOLD' } });
    expect(hold).toMatchObject({
      userId: user.id,
      requestId: res.body.request.id,
      amount: -100,
      balanceAfter: 900,
    });
  });

  it('[정상] 새로고침(다시 조회)해도 등록한 요청이 보인다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    const created = await createRequest(agent);

    const detail = await agent.get(`/api/requests/${created.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.request.title).toBe('자료구조 과제 코드 리뷰');
  });

  it('[잔액 부족] 잔액보다 큰 보상은 409로 거절되고, 요청도 만들어지지 않는다 (트랜잭션 롤백)', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    await createRequest(agent, { rewardPoints: 1000 }); // 잔액 0

    const res = await agent.post('/api/requests').send(validRequestBody({ rewardPoints: 10 }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_POINTS');
    expect(await prisma.helpRequest.count()).toBe(1);
    expect(await balanceOf(user.id)).toBe(0);
  });

  it('[입력 오류] 필수값 누락·범위 초과·지난 마감 시각은 400과 이유를 돌려준다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    const cases = [
      validRequestBody({ title: undefined }),
      validRequestBody({ rewardPoints: 5 }),
      validRequestBody({ rewardPoints: 1001 }),
      validRequestBody({ rewardPoints: 10.5 }),
      validRequestBody({ category: 'FOOD' }),
      validRequestBody({ dueAt: '2020-01-01T00:00:00Z' }),
      validRequestBody({ dueAt: 'not-a-date' }),
    ];
    for (const body of cases) {
      const res = await agent.post('/api/requests').send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.helpRequest.count()).toBe(0);
    expect(await balanceOf(user.id)).toBe(1000);
  });

  it('[인증] 로그인하지 않으면 401', async () => {
    const res = await request(app).post('/api/requests').send(validRequestBody());
    expect(res.status).toBe(401);
  });

  it('[권한] 관리자는 도움 요청을 등록할 수 없다 (403)', async () => {
    const { agent } = await createAdminAndLogin(app);
    const res = await agent.post('/api/requests').send(validRequestBody());
    expect(res.status).toBe(403);
    expect(await prisma.helpRequest.count()).toBe(0);
  });
});

describe('중복 등록 방지 (Idempotency-Key)', () => {
  it('[중복 요청] 같은 키로 다시 보내면 새로 만들지 않고 처음 요청을 돌려준다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    const first = await agent
      .post('/api/requests')
      .set('Idempotency-Key', 'key-12345678')
      .send(validRequestBody());
    const second = await agent
      .post('/api/requests')
      .set('Idempotency-Key', 'key-12345678')
      .send(validRequestBody());

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.replayed).toBe(true);
    expect(second.body.request.id).toBe(first.body.request.id);
    expect(await prisma.helpRequest.count()).toBe(1);
    expect(await balanceOf(user.id)).toBe(900);
  });

  it('[중복 요청] 같은 키로 동시에 5번 보내도 요청 1건, 포인트 차감 1번만 일어난다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        agent
          .post('/api/requests')
          .set('Idempotency-Key', 'double-click-key')
          .send(validRequestBody()),
      ),
    );

    expect(responses.filter((r) => r.status === 201)).toHaveLength(1);
    expect(responses.every((r) => r.status === 201 || r.status === 200)).toBe(true);
    expect(new Set(responses.map((r) => r.body.request.id)).size).toBe(1);
    expect(await prisma.helpRequest.count()).toBe(1);
    expect(await prisma.pointLedger.count({ where: { type: 'HOLD' } })).toBe(1);
    expect(await balanceOf(user.id)).toBe(900);
  });

  it('[입력 오류] 너무 짧은 키는 400', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    const res = await agent
      .post('/api/requests')
      .set('Idempotency-Key', 'abc')
      .send(validRequestBody());
    expect(res.status).toBe(400);
  });
});

describe('도움 요청 조회', () => {
  it('[정상] 목록은 최신순이며 상태·카테고리·검색어로 거르고 페이지를 나눈다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    await createRequest(agent, { title: '노트 빌려주세요', category: 'STUDY' });
    await createRequest(agent, { title: '짐 옮기기 도와주세요', category: 'ERRAND' });
    const third = await createRequest(agent, { title: '리액트 질문', category: 'TECH' });
    await agent.post(`/api/requests/${third.id}/cancel`);

    const all = await agent.get('/api/requests');
    expect(all.body.total).toBe(3);
    expect(all.body.items[0].title).toBe('리액트 질문');

    const open = await agent.get('/api/requests?status=OPEN');
    expect(open.body.total).toBe(2);

    const errand = await agent.get('/api/requests?category=ERRAND');
    expect(errand.body.items.map((r: { title: string }) => r.title)).toEqual([
      '짐 옮기기 도와주세요',
    ]);

    const search = await agent.get(`/api/requests?q=${encodeURIComponent('노트')}`);
    expect(search.body.total).toBe(1);

    const paged = await agent.get('/api/requests?page=2&size=2');
    expect(paged.body.items).toHaveLength(1);
  });

  it('[입력 오류] 잘못된 필터 값은 400, 없는 ID는 404', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    expect((await agent.get('/api/requests?status=WRONG')).status).toBe(400);
    expect((await agent.get('/api/requests/abc')).status).toBe(400);
    expect((await agent.get('/api/requests/9999')).status).toBe(404);
  });

  it('[정상] 상세에는 지금 할 수 있는 행동이 표시된다 (요청자 vs 다른 학생)', async () => {
    const alice = await signupAndLogin(app, 'Alice');
    const bob = await signupAndLogin(app, 'Bob');
    const r = await createRequest(alice.agent);

    const asOwner = await alice.agent.get(`/api/requests/${r.id}`);
    expect(asOwner.body.request.actions).toMatchObject({ edit: true, cancel: true, apply: false });

    const asOther = await bob.agent.get(`/api/requests/${r.id}`);
    expect(asOther.body.request.actions).toMatchObject({ edit: false, cancel: false, apply: true });
  });
});

describe('도움 요청 수정', () => {
  it('[정상] 요청자는 모집 중인 요청의 제목·내용을 수정할 수 있다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    const r = await createRequest(agent);
    const res = await agent.patch(`/api/requests/${r.id}`).send({ title: '수정된 제목' });
    expect(res.status).toBe(200);
    expect(res.body.request.title).toBe('수정된 제목');
  });

  it('[권한] 다른 사람의 요청은 수정할 수 없고 데이터는 그대로다', async () => {
    const alice = await signupAndLogin(app, 'Alice');
    const bob = await signupAndLogin(app, 'Bob');
    const r = await createRequest(alice.agent);

    const res = await bob.agent.patch(`/api/requests/${r.id}`).send({ title: '해킹' });
    expect(res.status).toBe(403);
    const saved = await prisma.helpRequest.findUniqueOrThrow({ where: { id: r.id } });
    expect(saved.title).toBe('자료구조 과제 코드 리뷰');
  });

  it('[입력 오류] 보상 포인트는 수정할 수 없다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    const r = await createRequest(agent);
    const res = await agent.patch(`/api/requests/${r.id}`).send({ rewardPoints: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('rewardPoints');
  });

  it('[상태 오류] 취소된 요청은 수정할 수 없다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    const r = await createRequest(agent);
    await agent.post(`/api/requests/${r.id}/cancel`);
    const res = await agent.patch(`/api/requests/${r.id}`).send({ title: '다시 수정' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
  });
});

describe('도움 요청 취소', () => {
  it('[정상] 취소하면 상태가 CANCELLED가 되고 묶였던 포인트가 환불된다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    const r = await createRequest(agent, { rewardPoints: 300 });
    expect(await balanceOf(user.id)).toBe(700);

    const res = await agent.post(`/api/requests/${r.id}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('CANCELLED');
    expect(await balanceOf(user.id)).toBe(1000);

    const refund = await prisma.pointLedger.findFirstOrThrow({ where: { type: 'REFUND' } });
    expect(refund).toMatchObject({ requestId: r.id, amount: 300, balanceAfter: 1000 });
  });

  it('[권한] 다른 사람의 요청은 취소할 수 없고 상태와 잔액은 그대로다', async () => {
    const alice = await signupAndLogin(app, 'Alice');
    const bob = await signupAndLogin(app, 'Bob');
    const r = await createRequest(alice.agent);

    const res = await bob.agent.post(`/api/requests/${r.id}/cancel`);
    expect(res.status).toBe(403);
    const saved = await prisma.helpRequest.findUniqueOrThrow({ where: { id: r.id } });
    expect(saved.status).toBe('OPEN');
    expect(await balanceOf(alice.user.id)).toBe(900);
  });

  it('[상태 오류] 이미 취소한 요청을 다시 취소하면 409이고 환불은 한 번뿐이다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    const r = await createRequest(agent);
    await agent.post(`/api/requests/${r.id}/cancel`);

    const again = await agent.post(`/api/requests/${r.id}/cancel`);
    expect(again.status).toBe(409);
    expect(again.body.error.message).toContain('모집 중');
    expect(await balanceOf(user.id)).toBe(1000);
  });

  it('[중복 요청] 취소를 동시에 두 번 보내도 한 번만 성공하고 환불도 한 번만 된다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Alice');
    const r = await createRequest(agent);

    const [a, b] = await Promise.all([
      agent.post(`/api/requests/${r.id}/cancel`),
      agent.post(`/api/requests/${r.id}/cancel`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await prisma.pointLedger.count({ where: { type: 'REFUND' } })).toBe(1);
    expect(await balanceOf(user.id)).toBe(1000);
  });
});
