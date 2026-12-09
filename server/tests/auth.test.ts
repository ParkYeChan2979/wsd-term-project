import request from 'supertest';
import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { MAX_FAILURES, WINDOW_MS } from '../src/lib/login-throttle.js';
import { DEFAULT_PASSWORD, signupAndLogin } from './helpers/auth.js';

const app = createApp();
const valid = { email: 'alice@test.com', password: DEFAULT_PASSWORD, nickname: 'Alice' };

describe('회원가입', () => {
  it('[정상] 가입하면 비밀번호는 해시로 저장되고 가입 보너스가 장부와 함께 지급된다', async () => {
    const res = await request(app).post('/api/auth/signup').send(valid);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      email: 'alice@test.com',
      pointBalance: 1000,
      role: 'STUDENT',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const saved = await prisma.user.findUniqueOrThrow({ where: { email: 'alice@test.com' } });
    expect(saved.passwordHash).not.toBe(DEFAULT_PASSWORD);
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$10\$/);

    const ledger = await prisma.pointLedger.findMany({ where: { userId: saved.id } });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ type: 'SIGNUP_BONUS', amount: 1000, balanceAfter: 1000 });
  });

  it('[입력 오류] 필수값이 빠지거나 형식이 틀리면 400과 이유를 돌려주고 저장하지 않는다', async () => {
    const cases = [
      { ...valid, email: undefined },
      { ...valid, email: 'not-an-email' },
      { ...valid, password: 'short1' },
      { ...valid, password: 'onlyletters' },
      { ...valid, nickname: 'A' },
    ];
    for (const body of cases) {
      const res = await request(app).post('/api/auth/signup').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toBeTruthy();
    }
    expect(await prisma.user.count()).toBe(0);
  });

  it('[중복] 이미 가입된 이메일은 409로 거절한다 (대소문자 무시)', async () => {
    await request(app).post('/api/auth/signup').send(valid);
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ ...valid, email: 'ALICE@test.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
    expect(await prisma.user.count()).toBe(1);
  });

  it('[중복 요청] 같은 이메일로 동시에 두 번 가입해도 계정과 보너스는 하나만 생긴다', async () => {
    const [a, b] = await Promise.all([
      request(app).post('/api/auth/signup').send(valid),
      request(app).post('/api/auth/signup').send(valid),
    ]);

    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.pointLedger.count()).toBe(1);
  });
});

describe('로그인과 인증', () => {
  it('[정상] 로그인하면 httpOnly 쿠키가 발급되고 /me로 내 정보를 볼 수 있다', async () => {
    await request(app).post('/api/auth/signup').send(valid);
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .send({ email: valid.email, password: valid.password });

    expect(login.status).toBe(200);
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toMatch(/token=/);
    expect(cookie).toMatch(/HttpOnly/i);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email: valid.email, pointBalance: 1000 });
  });

  it('[인증 실패] 비밀번호가 틀리거나 없는 이메일이면 같은 메시지의 401을 돌려준다', async () => {
    await request(app).post('/api/auth/signup').send(valid);
    const wrongPw = await request(app)
      .post('/api/auth/login')
      .send({ email: valid.email, password: 'wrongpass1' });
    const noUser = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.com', password: 'wrongpass1' });

    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body.error.message).toBe(noUser.body.error.message);
  });

  it('[인증 실패] 쿠키가 없거나 토큰이 위조되면 401', async () => {
    const noCookie = await request(app).get('/api/auth/me');
    expect(noCookie.status).toBe(401);

    const forged = jwt.sign({ sub: '1', role: 'ADMIN' }, 'attacker-secret-key-123456');
    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${forged}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('[권한] 비활성화된 계정은 기존 토큰이 있어도 접근할 수 없다', async () => {
    const { agent, user } = await signupAndLogin(app, 'Bob');
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('[정상] 로그아웃하면 쿠키가 지워져 /me에 접근할 수 없다', async () => {
    const { agent } = await signupAndLogin(app, 'Carol');
    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(204);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });
});

describe('로그인 시도 횟수 제한', () => {
  const login = (email: string, password: string) =>
    request(app).post('/api/auth/login').send({ email, password });

  afterEach(() => {
    vi.useRealTimers();
  });

  it(`[중복 요청] ${MAX_FAILURES}번 틀리면 올바른 비밀번호도 429로 막고 다시 시도할 시간을 알려준다`, async () => {
    await request(app).post('/api/auth/signup').send(valid);
    for (let i = 0; i < MAX_FAILURES; i += 1) {
      expect((await login(valid.email, 'wrongpass1')).status).toBe(401);
    }

    const blocked = await login(valid.email, valid.password);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(blocked.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.headers['set-cookie']).toBeUndefined();
  });

  it('[정상] 제한은 이메일별이며, 성공하면 실패 기록이 지워진다', async () => {
    await request(app).post('/api/auth/signup').send(valid);
    await request(app)
      .post('/api/auth/signup')
      .send({ ...valid, email: 'bob@test.com', nickname: 'Bob' });

    for (let i = 0; i < MAX_FAILURES - 1; i += 1) await login(valid.email, 'wrongpass1');
    expect((await login(valid.email, valid.password)).status).toBe(200); // 기록 초기화
    for (let i = 0; i < MAX_FAILURES - 1; i += 1) await login(valid.email, 'wrongpass1');
    expect((await login(valid.email, valid.password)).status).toBe(200);

    for (let i = 0; i < MAX_FAILURES; i += 1) await login(valid.email, 'wrongpass1');
    expect((await login('BOB@test.com', valid.password)).status).toBe(200); // 다른 계정은 영향 없음
  });

  it('[정상] 제한 시간이 지나면 다시 로그인할 수 있다', async () => {
    await request(app).post('/api/auth/signup').send(valid);
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let i = 0; i < MAX_FAILURES; i += 1) await login(valid.email, 'wrongpass1');
    expect((await login(valid.email, valid.password)).status).toBe(429);

    vi.setSystemTime(Date.now() + WINDOW_MS + 1000);
    expect((await login(valid.email, valid.password)).status).toBe(200);
  });
});
