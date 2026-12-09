import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { signupAndLogin } from './helpers/auth.js';
import { createMatchedRequest, createRequest } from './helpers/requests.js';

const app = createApp();

describe('내 활동', () => {
  it('[정상] 내 요청, 내 지원, 포인트 장부와 묶인 포인트를 조회한다', async () => {
    const alice = await signupAndLogin(app, 'Alice');
    const bob = await signupAndLogin(app, 'Bob');
    const r = await createMatchedRequest(alice.agent, bob.agent, { rewardPoints: 150 });
    await createRequest(bob.agent, { rewardPoints: 50, title: '밥의 요청' });

    const mine = await alice.agent.get('/api/me/requests');
    expect(mine.body.items.map((x: { id: number }) => x.id)).toEqual([r.id]);

    const apps = await bob.agent.get('/api/me/applications');
    expect(apps.body.items).toHaveLength(1);
    expect(apps.body.items[0]).toMatchObject({
      status: 'SELECTED',
      request: { id: r.id, statusLabel: '진행 중' },
    });

    const ledger = await alice.agent.get('/api/me/ledger');
    expect(ledger.body).toMatchObject({ balance: 850, held: 150 });
    expect(ledger.body.entries.map((e: { type: string }) => e.type)).toEqual([
      'HOLD',
      'SIGNUP_BONUS',
    ]);
  });

  it('[인증] 로그인하지 않으면 내 활동을 볼 수 없다', async () => {
    const { default: request } = await import('supertest');
    expect((await request(app).get('/api/me/ledger')).status).toBe(401);
  });
});
