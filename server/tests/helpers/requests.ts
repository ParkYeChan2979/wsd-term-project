import type { Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';

/** 마감 시각: 지금부터 hours시간 뒤 */
export const inHours = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();

export const validRequestBody = (overrides: Record<string, unknown> = {}) => ({
  title: '자료구조 과제 코드 리뷰',
  description: '연결 리스트 구현을 같이 봐 주실 분을 찾습니다.',
  category: 'TECH',
  rewardPoints: 100,
  dueAt: inHours(48),
  ...overrides,
});

/** 요청을 등록하고 응답의 request를 돌려준다. */
export async function createRequest(
  agent: TestAgent<Test>,
  overrides: Record<string, unknown> = {},
): Promise<{ id: number; status: string; rewardPoints: number }> {
  const res = await agent.post('/api/requests').send(validRequestBody(overrides));
  if (res.status !== 201) throw new Error(`create failed: ${JSON.stringify(res.body)}`);
  return res.body.request;
}

/** 요청 등록 → 지원 → 도우미 선택까지 마친 상태(MATCHED)를 만든다. */
export async function createMatchedRequest(
  requester: TestAgent<Test>,
  helper: TestAgent<Test>,
  overrides: Record<string, unknown> = {},
) {
  const r = await createRequest(requester, overrides);
  const applied = await helper
    .post(`/api/requests/${r.id}/applications`)
    .send({ message: '도와드릴게요!' });
  if (applied.status !== 201) throw new Error(`apply failed: ${JSON.stringify(applied.body)}`);
  const selected = await requester
    .post(`/api/requests/${r.id}/select`)
    .send({ applicationId: applied.body.application.id });
  if (selected.status !== 200) throw new Error(`select failed: ${JSON.stringify(selected.body)}`);
  return r;
}
