import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { signupAndLogin } from './helpers/auth.js';

const app = createApp();

describe('잘못된 HTTP 입력은 500이 아닌 4xx로 안내한다', () => {
  it('[입력 오류] 100KB를 넘는 본문은 500이 아닌 413으로 거절한다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    const res = await agent
      .post('/api/requests')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ title: 'x'.repeat(200_000) }));

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('[입력 오류] 숫자가 아니거나 DB 정수 범위를 넘는 경로 ID는 조회 전에 400으로 거절한다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    for (const id of ['99999999999', '2147483648', '1e3', '1.5', '-1', 'abc']) {
      const res = await agent.get(`/api/requests/${id}`);
      expect(res.status, id).toBe(400);
      expect(res.body.error.code, id).toBe('VALIDATION_ERROR');
    }
  });

  it('[입력 오류] 정수 범위를 넘는 지원서 ID로 철회·선택해도 400이다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');

    const withdraw = await agent.post('/api/applications/99999999999/withdraw');
    expect(withdraw.status).toBe(400);

    const select = await agent.post('/api/requests/1/select').send({ applicationId: 99999999999 });
    expect(select.status).toBe(400);
  });

  it('[입력 오류] 스키마에 따로 적지 않은 검증 메시지도 한국어로 안내한다', async () => {
    const { agent } = await signupAndLogin(app, 'Alice');
    const res = await agent.get('/api/requests?status=FOO');

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/[가-힣]/);
  });
});
